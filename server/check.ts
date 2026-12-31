import {
  type CheckSource,
  checkPerson,
  doubtsIn,
  peerOf,
  summaryOf,
  type Verdict,
} from '../app/notebook/check.ts'
import type { Reported } from '../app/notebook/comments.ts'
import { isObject } from '../app/notebook/records.ts'
import {
  type Book,
  type Context,
  CROWDED,
  fail,
  keyOf,
  open,
  readBook,
  readJson,
  reply,
  update,
  WRONG,
} from './book.ts'
import type { Lounge } from './lounge.ts'
import type { News } from './news.ts'
import type { Ranking } from './ranking.ts'
import type { Place, Reports } from './reports.ts'

/** 거래를 견주어 볼 순위의 사람 수 */
const CHECKED = 20
/** 한꺼번에 확인할 수 있는 거래 수 */
const RECORDS_MAX = 5000

interface Parts {
  ranking: Ranking
  news: News
  lounge: Lounge
  reports: Reports
  /** 바뀐 공책을 순위와 뉴스에 옮긴다. */
  publish: (id: string, book: Book) => Promise<void>
}

const isVerdict = (value: unknown): value is Verdict =>
  value === 'new' || value === 'verified' || value === 'excluded'

/** 운영자가 순위의 거래와 신고된 글을 확인하는 곳 */
export function createCheck({ store, ownerId }: Context, parts: Parts) {
  const { ranking, news, lounge, reports, publish } = parts

  async function bookOf(id: string): Promise<CheckSource[]> {
    const book = readBook((await store.get(keyOf(id)))?.body ?? null)
    return book ? [{ id, ...book }] : []
  }

  /** 순위의 앞쪽 사람들. 뺀 거래가 있는 사람은 다시 넣을 수 있도록 뒤에 있어도 함께 준다. */
  async function readTop(): Promise<CheckSource[]> {
    const ranks = await ranking.read()
    const shown = ranks.filter((rank, index) => index < CHECKED || rank.hasExcluded)
    return (await Promise.all(shown.map(({ id }) => bookOf(id)))).flat()
  }

  /** 신고된 글을 있던 곳에서 다시 읽는다. 그새 지워졌거나 물린 것은 목록에서도 지운다. */
  async function readReported(places: Place[]): Promise<Reported[]> {
    const found = await Promise.all(
      places.map(async (place) => {
        const isNews = place.place === 'news'
        const near = isNews
          ? await news.commentsOf(place.news)
          : await lounge.postsNear(place.comment)
        const stored = near.find(({ id, reports: own }) => id === place.comment && own)
        if (!stored) return { place, reported: null }
        const { id, by, name, at, text, reports: reporters = [] } = stored
        const comment = { id, by, name, at, text }
        return { place, reported: { place: place.place, news: place.news, comment, reporters } }
      }),
    )
    const gone = found.filter(({ reported }) => !reported).map(({ place }) => place)
    if (gone.length > 0) await reports.drop(gone)
    return found.flatMap(({ reported }) => reported ?? []).toReversed()
  }

  async function list(): Promise<Response> {
    const [sources, desk] = await Promise.all([readTop(), reports.read()])
    const peers = sources.map(peerOf)
    const people = sources.map((source) => checkPerson(source, peers))
    const [reported, muted] = await Promise.all([
      readReported(desk.reported),
      Promise.all(desk.muted.map(bookOf)),
    ])
    return reply({
      people: people.map(summaryOf),
      doubts: people.flatMap(doubtsIn).toSorted((a, b) => b.counted - a.counted),
      reported,
      muted: muted.flat().map(({ id, notebook }) => ({ id, name: notebook.name })),
    })
  }

  async function person(id: string): Promise<Response> {
    const [[source], others] = await Promise.all([bookOf(id), readTop()])
    if (!source) return fail(409, '지워졌거나 없는 공책이에요.')
    return reply(checkPerson(source, others.map(peerOf)))
  }

  /** 운영자가 정한 것만 바꾼다. 공책의 기록은 바뀌지 않는다. */
  async function judge(id: string, edit: (book: Book) => Partial<Book> | null): Promise<Response> {
    const done = await update<Book | null>(store, keyOf(id), (body) => {
      const book = readBook(body)
      const edited = book && edit(book)
      if (!book || !edited) return [null, null]
      const next = { ...book, ...edited }
      return [JSON.stringify(next), next]
    })
    if (!done) return fail(503, CROWDED)
    if (!done.result) return fail(409, '그 사이에 지워진 거래예요. 새로고침해 주세요.')
    await publish(id, done.result)
    return person(id)
  }

  async function change(request: Request): Promise<Response> {
    const action = await readJson(request, 60_000)
    if (!isObject(action) || typeof action.id !== 'string') return fail(400, WRONG)
    const { id } = action

    if (action.type === 'mute' && typeof action.isMuted === 'boolean') {
      const { isMuted } = action
      if (id === ownerId) return fail(409, '운영자는 막을 수 없어요.')
      const answer = await judge(id, () => ({ isMuted }))
      if (answer.ok) await reports.mute(id, isMuted)
      return answer
    }

    const { verdict, records } = action
    if (action.type !== 'judge' || !isVerdict(verdict) || !Array.isArray(records)) {
      return fail(400, WRONG)
    }
    const chosen = new Set(records.filter((record) => typeof record === 'number'))
    if (chosen.size === 0 || chosen.size > RECORDS_MAX) return fail(400, WRONG)
    return judge(id, ({ notebook, excluded, verified }) => {
      const known = new Set(notebook.records.map((record) => record.id))
      if ([...chosen].some((record) => !known.has(record))) return null
      const mark = (marked: number[], isOn: boolean) => [
        ...marked.filter((record) => !chosen.has(record)),
        ...(isOn ? chosen : []),
      ]
      return {
        excluded: mark(excluded, verdict === 'excluded'),
        verified: mark(verified, verdict === 'verified'),
      }
    })
  }

  return async function check(request: Request): Promise<Response> {
    const opened = await open(store, request)
    if (!opened || opened.id !== ownerId) return fail(403, '운영자만 볼 수 있어요.')
    if (request.method === 'PATCH') return change(request)
    const id = new URL(request.url, 'http://localhost').searchParams.get('id')
    return id === null ? list() : person(id)
  }
}
