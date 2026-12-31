import { koreanTime } from '../app/lib/clock.ts'
import { applyAction, tidyName } from '../app/notebook/actions.ts'
import { type Code, formatCode, ID_LENGTH, KEY_LENGTH } from '../app/notebook/code.ts'
import { createNotebook, isObject, parseNotebook, readLedger } from '../app/notebook/records.ts'
import {
  type Book,
  BOOK_MAX,
  codeOf,
  type Context,
  CROWDED,
  fail,
  hashOf,
  keyOf,
  NO_CODE,
  open,
  pick,
  readJson,
  reply,
  replyToAll,
  unlock,
  update,
  WRONG,
} from './book.ts'
import { createCheck } from './check.ts'
import { addressOf, createThrottle, MINUTE, takeNotebook } from './limit.ts'
import { createLounge } from './lounge.ts'
import { createNews } from './news.ts'
import { createRanking } from './ranking.ts'
import { createHourRate } from './rate.ts'
import { createReports } from './reports.ts'
import type { Store } from './store.ts'

interface Services {
  store: Store
  /** 지금 발표된 환율. 받지 못하면 null */
  fetchRate: () => Promise<number | null>
  now: () => number
  /** 순위와 신고를 확인할 수 있는 공책의 번호. 없으면 아무도 못 한다. */
  ownerId?: string | undefined
}

/** 한 주소에서 1분에 보낼 수 있는 요청. 여럿이 한 주소를 쓰는 곳도 있어 넉넉히 둔다. */
export const EACH_MINUTE = 300
/** 한 주소에서 1분에 만들 수 있는 공책 */
const NEW_MINUTE = 10
/** 한 공책에 1분, 하루에 적을 수 있는 횟수 */
const WRITE_MINUTE = 30
export const WRITE_DAY = 300

const BUSY = '요청이 너무 잦아요. 1분쯤 뒤에 다시 해 주세요.'

type Handler = (request: Request) => Promise<Response>

export function createApi({ store, fetchRate, now, ownerId }: Services) {
  const isBusy = createThrottle(now)
  const context: Context = { store, now, ownerId, isBusy }
  const readRate = createHourRate({ store, fetchRate, now })
  const reports = createReports(store)
  const ranking = createRanking(store)
  const news = createNews(context, reports)
  const lounge = createLounge(context, reports)

  /** 바뀐 공책을 순위와 뉴스에도 옮긴다. 거래는 이미 적혔으므로, 실패하면 다음에 적을 때 다시 맞춘다. */
  const publish = async (id: string, book: Book): Promise<void> => {
    const results = await Promise.allSettled([ranking.publish(id, book), news.publish(id, book)])
    for (const result of results) if (result.status === 'rejected') console.error(result.reason)
  }
  const check = createCheck(context, { ranking, news, lounge, reports, publish })

  async function answer(id: string, book: Book, code?: Code): Promise<Response> {
    const isOwner = id === ownerId
    return reply({
      notebook: book.notebook,
      isImported: book.isImported,
      excluded: book.excluded,
      isOwner,
      now: now(),
      ...(isOwner && { waiting: (await reports.read()).reported.length }),
      ...(code && { code: formatCode(code) }),
    })
  }

  /** 새 공책을 만들고 코드를 준다. */
  async function create(request: Request): Promise<Response> {
    const address = addressOf(request)
    if (isBusy(`new ${address}`, NEW_MINUTE, MINUTE)) return fail(429, BUSY)
    const value = await readJson(request, BOOK_MAX)
    if (!isObject(value)) return fail(400, WRONG)
    const old = value.notebook === undefined ? null : parseNotebook(JSON.stringify(value.notebook))
    if (value.notebook !== undefined && !(old && readLedger(old).isValid)) {
      return fail(400, '전에 적은 기록을 읽지 못했어요.')
    }
    const base = old ?? createNotebook()
    const name = tidyName(typeof value.name === 'string' ? value.name : base.name)
    const started = { ...base, name }

    const isTaken = await takeNotebook(store, address, now())
    if (isTaken === null) return fail(503, CROWDED)
    if (!isTaken) {
      return fail(429, '오늘은 새 공책을 더 만들 수 없어요. 내일 다시 해 주세요.')
    }
    const key = pick(KEY_LENGTH)
    const book: Book = {
      hash: hashOf(key),
      notebook: started,
      isImported: started.records.length > 0,
      excluded: [],
      verified: [],
      isMuted: false,
      writes: { day: '', count: 0 },
    }
    const body = JSON.stringify(book)
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const id = pick(ID_LENGTH)
      // 이미 있는 번호면 적히지 않으므로 다른 번호를 뽑는다.
      if (await store.put(keyOf(id), { rev: 1, body })) return answer(id, book, { id, key })
    }
    return fail(503, '번호를 만들지 못했어요. 다시 해 주세요.')
  }

  async function change(request: Request): Promise<Response> {
    const code = codeOf(request)
    if (!code) return fail(401, NO_CODE)
    // 남이 틀린 열쇠로 요청해 주인을 막지 못하도록 열쇠까지 넣어 센다.
    if (isBusy(`write ${code.id} ${hashOf(code.key)}`, WRITE_MINUTE, MINUTE)) return fail(429, BUSY)
    const action = await readJson(request)
    const isWrite = isObject(action) && action.type === 'write'
    const current = isWrite ? (await readRate()).rate : null
    const at = koreanTime(now())
    const day = at.slice(0, 10)

    const done = await update<Book | Response>(store, keyOf(code.id), (body) => {
      const book = unlock(body, code.key)
      if (!book) return [null, fail(401, NO_CODE)]
      const count = book.writes.day === day ? book.writes.count : 0
      if (count >= WRITE_DAY) {
        return [null, fail(429, '오늘 적을 수 있는 만큼 다 적었어요. 내일 다시 적어 주세요.')]
      }
      const result = applyAction(book.notebook, action, { now: at, rate: current })
      if ('problem' in result) return [null, fail(409, result.problem)]
      // 지운 거래의 id는 다음 거래가 다시 쓸 수 있으므로, 운영자가 표시한 것도 함께 지운다.
      const { records } = result.notebook
      const known = new Set(records.map((record) => record.id))
      const changed = isObject(action) && action.type === 'change' ? action.id : null
      const next: Book = {
        ...book,
        notebook: result.notebook,
        isImported: book.isImported && records.length > 0,
        excluded: book.excluded.filter((id) => known.has(id)),
        verified: book.verified.filter((id) => known.has(id) && id !== changed),
        writes: { day, count: count + 1 },
      }
      const text = JSON.stringify(next)
      if (Buffer.byteLength(text) > BOOK_MAX) return [null, fail(409, '공책이 가득 찼어요.')]
      return [text, next]
    })
    if (!done) return fail(503, CROWDED)
    if (done.result instanceof Response) return done.result
    await publish(code.id, done.result)
    return answer(code.id, done.result)
  }

  /** 공책과, 그 사람이 남긴 글과 하트와 신고를 모두 지운다. 다시 쓰이지 않도록 번호만 남긴다. */
  async function erase(request: Request): Promise<Response> {
    const opened = await open(store, request)
    const code = codeOf(request)
    if (!opened || !code) return fail(401, NO_CODE)
    const { id } = opened
    if (id === ownerId) return fail(409, '운영자 공책은 지울 수 없어요.')
    if (isBusy(`erase ${id}`, 5, MINUTE)) return fail(429, BUSY)
    // 다 지우기 전에 실패하면 다시 할 수 있도록 공책을 맨 나중에 지운다.
    await Promise.all([ranking.publish(id, null), news.publish(id, null), lounge.erase(id)])
    await news.erase(id)
    await reports.mute(id, false)
    const done = await update(store, keyOf(id), (body) => [
      unlock(body, code.key) ? 'null' : null,
      null,
    ])
    return done ? reply({ isErased: true }) : fail(503, CROWDED)
  }

  async function notebook(request: Request): Promise<Response> {
    if (request.method === 'POST') return create(request)
    if (request.method === 'PATCH') return change(request)
    if (request.method === 'DELETE') return erase(request)
    const opened = await open(store, request)
    return opened ? answer(opened.id, opened.book) : fail(401, NO_CODE)
  }

  /** 이 시간에 모두가 함께 쓰는 환율 */
  async function rate(): Promise<Response> {
    const current = await readRate()
    return current.rate === null ? fail(503, '환율을 불러오지 못했어요.') : replyToAll(current, 10)
  }

  const limited =
    (handler: Handler): Handler =>
    async (request) =>
      isBusy(`all ${addressOf(request)}`, EACH_MINUTE, MINUTE) ? fail(429, BUSY) : handler(request)

  return {
    notebook: limited(notebook),
    ranking: limited(ranking.ranking),
    check: limited(check),
    news: limited(news.news),
    lounge: limited(lounge.lounge),
    rate: limited(rate),
  }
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
