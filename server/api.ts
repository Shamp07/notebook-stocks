import { koreanTime } from '../app/lib/clock.ts'
import { applyAction, tidyName } from '../app/notebook/actions.ts'
import { type Code, formatCode, ID_LENGTH, KEY_LENGTH } from '../app/notebook/code.ts'
import { checkBooks } from '../app/notebook/check.ts'
import { type Rank, readRanks, rerank, topRanks } from '../app/notebook/ranking.ts'
import { createNotebook, isObject, parseNotebook, readLedger } from '../app/notebook/records.ts'
import {
  type Book,
  BOOK_MAX,
  fail,
  hashOf,
  keyOf,
  open,
  pick,
  readBook,
  readJson,
  RETRIES,
} from './book.ts'
import { createNews } from './news.ts'
import { createDayRate, type Rate } from './rate.ts'
import type { Store } from './store.ts'

interface Services {
  store: Store
  /** 지금 발표된 환율. 받지 못하면 null */
  fetchRate: () => Promise<Rate | null>
  now: () => number
  /** 순위의 거래를 확인하고 뺄 수 있는 공책의 번호. 없으면 아무도 못 한다. */
  ownerId?: string | undefined
}

const RANKING = 'ranking'
/** 운영자에게 보여 줄 공책 수 */
const CHECKED = 20
const ranksOf = (body = '[]'): Rank[] => readRanks(JSON.parse(body))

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

export function createApi({ store, fetchRate, now, ownerId }: Services) {
  const readRate = createDayRate({ store, fetchRate, now })
  const { news, updateNews } = createNews({ store, now, ownerId })
  /** 바뀐 공책을 순위와 뉴스에도 옮긴다. */
  const publish = (id: string, book: Book) =>
    Promise.all([updateRanking(store, id, book), updateNews(id, book)])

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
    const today = isWrite ? await readRate() : null
    for (let attempt = 0; attempt < RETRIES; attempt += 1) {
      const opened = await open(store, request)
      if (!opened) return fail(401, '코드가 맞지 않아요.')
      const { id, rev, book } = opened
      const result = applyAction(book.notebook, action, {
        now: koreanTime(now()),
        rate: today?.rate ?? null,
      })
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
        await publish(id, next)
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

  /** 오늘 하루 모두가 함께 쓰는 환율 */
  async function rate(): Promise<Response> {
    const today = await readRate()
    if (!today) return fail(503, '환율을 불러오지 못했어요.')
    return Response.json(
      { rate: today.rate, date: today.date },
      { headers: { 'Cache-Control': 'no-store' } },
    )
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
        await publish(id, next)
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

  return { notebook, ranking, check, news, rate }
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
