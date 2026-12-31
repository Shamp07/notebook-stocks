/** 테스트에서 서버를 부르는 방법 */
import type { Action } from '../app/notebook/actions.ts'
import {
  type Doubt,
  type PersonSummary,
  readDoubts,
  readPerson,
  readSummaries,
} from '../app/notebook/check.ts'
import { readCode } from '../app/notebook/code.ts'
import { readReported } from '../app/notebook/comments.ts'
import { type LoungeAction, readLoungePage } from '../app/notebook/lounge.ts'
import { type NewsAction, readArticles } from '../app/notebook/news.ts'
import { readRanks } from '../app/notebook/ranking.ts'
import { isObject, type Notebook } from '../app/notebook/records.ts'
import { createApi } from './api.ts'
import { memoryStore, type Store } from './store.ts'

export interface Reply {
  notebook: Notebook
  isImported: boolean
  excluded: number[]
  isOwner: boolean
  waiting?: number
  code: string
  problem?: string
}

export interface CheckReply {
  people: PersonSummary[]
  doubts: Doubt[]
}

export const samsung = 'KRX:005930'
/** 월요일 오전 열 시 */
export const START = Date.parse('2027-01-04T10:00:07+09:00')

export const idOf = (code: string): string => readCode(code)?.id ?? ''

let people = 0

export const request = (
  path: string,
  method: string,
  code: string,
  body?: unknown,
  address = '',
) => {
  // 새 공책을 만드는 사람은 저마다 다른 곳에서 온 것으로 한다.
  people += 1
  const from =
    address ||
    (method === 'POST' ? `10.0.${String(people >> 8)}.${String(people & 255)}` : '10.1.1.1')
  return new Request(`http://localhost${path}`, {
    method,
    headers: { ...(code && { Authorization: `Bearer ${code}` }), 'x-real-ip': from },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  })
}
const read = async (response: Response) => {
  const value: unknown = await response.json()
  const problem = isObject(value) && typeof value.problem === 'string' ? value.problem : undefined
  return { status: response.status, value, problem, response }
}

export function setUp(store: Store = memoryStore(), ownerId?: string) {
  const clock = { now: START }
  const api = createApi({
    store,
    fetchRate: () => Promise.resolve(1300),
    now: () => clock.now,
    ownerId,
  })
  const call = async (method: string, code: string, body?: unknown, address?: string) => {
    const response = await api.notebook(request('/api/notebook', method, code, body, address))
    // eslint-disable-next-line typescript/no-unsafe-type-assertion -- 테스트가 모양을 확인한다
    const reply = (await response.json()) as Reply
    return { status: response.status, ...reply }
  }

  return {
    api,
    clock,
    call,
    /** 공책을 펴고 코드를 받는다. */
    open: async (name = '') => (await call('POST', '', { name })).code,
    act: (code: string, action: Action) => call('PATCH', code, action),
    checkList: async (code: string) => {
      const { status, value } = await read(await api.check(request('/api/check', 'GET', code)))
      const list = isObject(value) ? value : {}
      return {
        status,
        people: readSummaries(list.people),
        doubts: readDoubts(list.doubts),
        reported: readReported(list.reported),
        muted: Array.isArray(list.muted) ? list.muted : [],
      }
    },
    person: async (code: string, id: string) => {
      const path = `/api/check?id=${id}`
      const { status, value } = await read(await api.check(request(path, 'GET', code)))
      return { status, person: readPerson(value) }
    },
    judge: async (code: string, body: unknown) => {
      const { status, value } = await read(
        await api.check(request('/api/check', 'PATCH', code, body)),
      )
      return { status, person: readPerson(value) }
    },
    news: async (code: string, action?: NewsAction) => {
      const method = action ? 'PATCH' : 'GET'
      const { value, ...rest } = await read(
        await api.news(request('/api/news', method, code, action)),
      )
      return { ...rest, articles: readArticles(value) }
    },
    lounge: async (code: string, action?: LoungeAction | number) => {
      const isRead = action === undefined || typeof action === 'number'
      const path =
        typeof action === 'number' ? `/api/lounge?before=${String(action)}` : '/api/lounge'
      const body = isRead ? undefined : action
      const { value, ...rest } = await read(
        await api.lounge(request(path, isRead ? 'GET' : 'PATCH', code, body)),
      )
      return { ...rest, ...readLoungePage(value) }
    },
    ranks: async () => {
      const { value } = await read(await api.ranking(request('/api/ranking', 'GET', '')))
      return readRanks(value)
    },
  }
}

export function trade(side: 'buy' | 'sell', price: number, quantity = 10) {
  const draft = { symbol: samsung, side, price, rate: 1, quantity, reason: '', memo: '' }
  return { type: 'write', draft } satisfies Action
}
