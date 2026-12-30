import { createHash, randomInt, timingSafeEqual } from 'node:crypto'

import { koreanTime } from '../app/lib/clock.ts'
import { applyAction, tidyName } from '../app/notebook/actions.ts'
import {
  type Code,
  formatCode,
  ID_LENGTH,
  KEY_LENGTH,
  LETTERS,
  readCode,
} from '../app/notebook/code.ts'
import { checkBooks } from '../app/notebook/check.ts'
import { type Rank, readRanks, rerank, topRanks } from '../app/notebook/ranking.ts'
import {
  createNotebook,
  isObject,
  type Notebook,
  parseNotebook,
  readLedger,
} from '../app/notebook/records.ts'
import type { Store } from './store.ts'

interface Services {
  store: Store
  readRate: () => Promise<number | null>
  now: () => number
  /** 순위의 거래를 확인하고 뺄 수 있는 공책의 번호. 없으면 아무도 못 한다. */
  ownerId?: string | undefined
}

/** 저장하는 공책 */
interface Book {
  /** 열쇠의 SHA-256. 열쇠는 저장하지 않는다. */
  hash: string
  notebook: Notebook
  /** 브라우저에만 저장하던 때의 기록이 섞였는지. 확인할 수 없어 순위에서 뺀다. */
  isImported: boolean
  /** 운영자가 순위에서 뺀 거래의 id */
  excluded: number[]
}

const RANKING = 'ranking'
const RETRIES = 5
/** 운영자에게 보여 줄 공책 수 */
const CHECKED = 20
/** DynamoDB 한 칸은 400KB까지다. */
const BOOK_MAX = 350_000

const keyOf = (id: string): string => `book#${id}`
const hashOf = (key: string): string => createHash('sha256').update(key).digest('hex')

function pick(length: number): string {
  return Array.from({ length }, () => LETTERS[randomInt(LETTERS.length)]).join('')
}

function fail(status: number, problem: string): Response {
  return Response.json({ problem }, { status, headers: { 'Cache-Control': 'no-store' } })
}

function readBook(body: string): Book | null {
  const value: unknown = JSON.parse(body)
  if (!isObject(value) || typeof value.hash !== 'string') return null
  const notebook = parseNotebook(JSON.stringify(value.notebook))
  if (!notebook) return null
  const excluded = Array.isArray(value.excluded)
    ? value.excluded.filter((id) => typeof id === 'number')
    : []
  return { hash: value.hash, notebook, isImported: value.isImported === true, excluded }
}

const ranksOf = (body = '[]'): Rank[] => readRanks(JSON.parse(body))

async function readJson(request: Request): Promise<unknown> {
  try {
    const text = await request.text()
    return text.length > BOOK_MAX ? null : JSON.parse(text)
  } catch {
    return null
  }
}

/** 요청에 적힌 코드가 맞으면 그 공책을 준다. */
async function open(store: Store, request: Request) {
  const code = readCode(request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? '')
  if (!code) return null
  const item = await store.get(keyOf(code.id))
  const book = item && readBook(item.body)
  if (!book) return null
  const isOwner = timingSafeEqual(Buffer.from(hashOf(code.key)), Buffer.from(book.hash))
  return isOwner ? { id: code.id, rev: item.rev, book } : null
}

async function updateRanking(store: Store, id: string, book: Book) {
  try {
    for (let attempt = 0; attempt < RETRIES; attempt += 1) {
      const item = await store.get(RANKING)
      const before = JSON.stringify(ranksOf(item?.body))
      const body = JSON.stringify(rerank(ranksOf(item?.body), id, book, !book.isImported))
      if (body === before) return
      if (await store.put(RANKING, { rev: (item?.rev ?? 0) + 1, body })) return
    }
    console.error('순위를 고치지 못했습니다. 동시에 바뀐 공책이 많습니다.')
  } catch (error) {
    // 거래는 이미 적혔다. 순위는 다음에 적을 때 다시 맞춘다.
    console.error('순위를 고치지 못했습니다.', error)
  }
}

export function createApi({ store, readRate, now, ownerId }: Services) {
  const reply = (id: string, book: Book, code?: Code): Response =>
    Response.json(
      {
        notebook: book.notebook,
        isImported: book.isImported,
        excluded: book.excluded,
        isOwner: id === ownerId,
        now: now(),
        ...(code && { code: formatCode(code) }),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )

  /** 새 공책을 만들고 코드를 준다. */
  async function create(request: Request): Promise<Response> {
    const value = await readJson(request)
    if (!isObject(value)) return fail(400, '보낸 내용이 올바르지 않아요.')
    const old = value.notebook === undefined ? null : parseNotebook(JSON.stringify(value.notebook))
    if (value.notebook !== undefined && !(old && readLedger(old).isValid)) {
      return fail(400, '전에 적은 기록을 읽지 못했어요.')
    }
    const base = old ?? createNotebook()
    const started = {
      ...base,
      name: tidyName(typeof value.name === 'string' ? value.name : base.name),
    }

    const key = pick(KEY_LENGTH)
    const book: Book = {
      hash: hashOf(key),
      notebook: started,
      isImported: started.records.length > 0,
      excluded: [],
    }
    const body = JSON.stringify(book)
    for (let attempt = 0; attempt < RETRIES; attempt += 1) {
      const id = pick(ID_LENGTH)
      // 이미 있는 번호면 적히지 않으므로 다른 번호를 뽑는다.
      if (await store.put(keyOf(id), { rev: 1, body })) return reply(id, book, { id, key })
    }
    return fail(503, '번호를 만들지 못했어요. 다시 해 주세요.')
  }

  async function change(request: Request): Promise<Response> {
    const action = await readJson(request.clone())
    const isWrite = isObject(action) && action.type === 'write'
    const rate = isWrite ? await readRate() : null
    for (let attempt = 0; attempt < RETRIES; attempt += 1) {
      const opened = await open(store, request)
      if (!opened) return fail(401, '코드가 맞지 않아요.')
      const { id, rev, book } = opened
      const result = applyAction(book.notebook, action, { now: koreanTime(now()), rate })
      if ('problem' in result) return fail(409, result.problem)
      const isImported = book.isImported && result.notebook.records.length > 0
      // 지운 거래의 id는 다음 거래가 다시 쓸 수 있으므로 함께 지운다.
      const excluded = book.excluded.filter((record) =>
        result.notebook.records.some((one) => one.id === record),
      )
      const next = { ...book, notebook: result.notebook, isImported, excluded }
      const body = JSON.stringify(next)
      if (Buffer.byteLength(body) > BOOK_MAX) return fail(409, '공책이 가득 찼어요.')
      if (await store.put(keyOf(id), { rev: rev + 1, body })) {
        await updateRanking(store, id, next)
        return reply(id, next)
      }
    }
    return fail(503, '다른 곳에서 함께 적고 있어요. 다시 해 주세요.')
  }

  async function notebook(request: Request): Promise<Response> {
    if (request.method === 'POST') return create(request)
    if (request.method === 'PATCH') return change(request)
    const opened = await open(store, request)
    return opened ? reply(opened.id, opened.book) : fail(401, '코드가 맞지 않아요.')
  }

  async function ranking(): Promise<Response> {
    const item = await store.get(RANKING)
    return Response.json(topRanks(ranksOf(item?.body)), {
      headers: { 'Cache-Control': 'no-store' },
    })
  }

  async function list(): Promise<Response> {
    const ranks = ranksOf((await store.get(RANKING))?.body)
    const shown = ranks.filter((rank, index) => index < CHECKED || rank.hasExcluded)
    const books = await Promise.all(
      shown.map(async ({ id }) => {
        const item = await store.get(keyOf(id))
        const book = item && readBook(item.body)
        return book ? [{ id, ...book }] : []
      }),
    )
    return Response.json(checkBooks(books.flat()), { headers: { 'Cache-Control': 'no-store' } })
  }

  /** 운영자가 거래 하나를 순위에서 빼거나 다시 넣는다. 공책의 기록은 바뀌지 않는다. */
  async function exclude(request: Request): Promise<Response> {
    const value = await readJson(request)
    if (
      !isObject(value) ||
      typeof value.id !== 'string' ||
      typeof value.record !== 'number' ||
      typeof value.isExcluded !== 'boolean'
    ) {
      return fail(400, '보낸 내용이 올바르지 않아요.')
    }
    const { id, record, isExcluded } = value
    for (let attempt = 0; attempt < RETRIES; attempt += 1) {
      const item = await store.get(keyOf(id))
      const book = item && readBook(item.body)
      if (!item || !book?.notebook.records.some((one) => one.id === record)) {
        return fail(409, '그 사이에 지워진 거래예요. 새로고침해 주세요.')
      }
      const others = book.excluded.filter((one) => one !== record)
      const next = { ...book, excluded: isExcluded ? [...others, record] : others }
      if (await store.put(keyOf(id), { rev: item.rev + 1, body: JSON.stringify(next) })) {
        await updateRanking(store, id, next)
        return list()
      }
    }
    return fail(503, '다른 곳에서 함께 적고 있어요. 다시 해 주세요.')
  }

  async function check(request: Request): Promise<Response> {
    const opened = await open(store, request)
    if (!opened || opened.id !== ownerId) return fail(403, '운영자만 볼 수 있어요.')
    return request.method === 'PATCH' ? exclude(request) : list()
  }

  return { notebook, ranking, check }
}

/** 저장소에 닿지 못하면 까닭은 기록에 남기고, 사용자에게는 짧게 알린다. */
export async function guard(run: () => Promise<Response>): Promise<Response> {
  try {
    return await run()
  } catch (error) {
    console.error(error)
    return fail(503, '지금은 공책을 저장하거나 불러올 수 없어요.')
  }
}
