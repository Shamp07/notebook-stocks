import { koreanTime } from '../lib/clock'
import { createStored } from '../lib/createStored'
import type { Action } from './actions'
import {
  type Doubt,
  type Person,
  type PersonSummary,
  readDoubts,
  readPerson,
  readSummaries,
  type Verdict,
} from './check'
import { formatCode, readCode } from './code'
import { readReported, type Reported } from './comments'
import { forgetGlance, forgetLooks } from './looks'
import { type LoungeAction, type LoungePage, readLoungePage } from './lounge'
import { type Article, type NewsAction, readArticles } from './news'
import { createNotebook, isObject, type Notebook, parseNotebook } from './records'
import { codeOf, defaultStocks, type Stock } from './stocks'

/** 서버의 공책을 마지막으로 받아 둔 것. 코드가 없으면 서버에 저장하기 전에 적은 공책이다. */
const stored = createStored<Notebook>({
  key: 'notebook-stocks-records',
  parse: parseNotebook,
  create: createNotebook,
  initial: createNotebook(),
})

interface Account {
  /** 이 기기에서 쓰는 공책의 코드. 아직 없으면 빈 글 */
  code: string
  /** 서버에 저장하기 전의 기록이 섞여 순위에서 빠지는지 */
  isImported: boolean
  /** 운영자가 순위에서 뺀 거래의 id */
  excluded: number[]
  /** 순위의 거래를 확인할 수 있는 공책인지. 서버가 다시 확인한다. */
  isOwner: boolean
  /** 운영자가 볼 신고 수 */
  waiting: number
}

function readAccount(value: Record<string, unknown>, code: string): Account {
  return {
    code,
    isImported: value.isImported === true,
    excluded: Array.isArray(value.excluded)
      ? value.excluded.filter((id) => typeof id === 'number')
      : [],
    isOwner: value.isOwner === true,
    waiting: typeof value.waiting === 'number' ? value.waiting : 0,
  }
}

const noAccount: Account = {
  code: '',
  isImported: false,
  excluded: [],
  isOwner: false,
  waiting: 0,
}

const account = createStored<Account>({
  key: 'notebook-stocks-account',
  parse: (text) => {
    try {
      const value: unknown = JSON.parse(text ?? 'null')
      if (!isObject(value) || typeof value.code !== 'string') return null
      return readAccount(value, value.code)
    } catch {
      return null
    }
  },
  create: () => noAccount,
  initial: noAccount,
})

export const useNotebook = stored.useStored
export const useAccount = account.useStored

/** 지금 공책의 번호. 아직 없으면 빈 글 */
export function useMyId(): string {
  return readCode(useAccount().code)?.id ?? ''
}

/** 가진 주식을 바꾸는 일 */
const trades: Action['type'][] = ['write', 'change', 'erase', 'reset']

const OFFLINE = '서버에 닿지 못했어요. 잠시 뒤 다시 해 주세요.'

/** 서버 시계가 이 기기보다 얼마나 빠른지 */
let clockGap = 0

/** 보낸 차례와, 마지막으로 화면에 옮긴 답의 차례 */
let sent = 0
let applied = 0

type Reply = { notebook: Notebook } | { problem: string }

async function call(method: string, code: string, body?: unknown): Promise<Reply> {
  const before = account.read().code
  sent += 1
  const order = sent
  let value: unknown
  try {
    const response = await fetch('/api/notebook', {
      method,
      headers: { Authorization: `Bearer ${code}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(15_000),
      ...(body !== undefined && { body: JSON.stringify(body) }),
    })
    value = await response.json()
  } catch {
    return { problem: OFFLINE }
  }
  if (!isObject(value)) return { problem: OFFLINE }
  if (typeof value.problem === 'string') return { problem: value.problem }
  const notebook = parseNotebook(JSON.stringify(value.notebook ?? null))
  if (!notebook) return { problem: OFFLINE }

  // 기다리는 사이에 다른 공책으로 바꿨거나, 나중에 보낸 것의 답이 먼저 왔으면 덮어쓰지 않는다.
  if (account.read().code !== before || order < applied) return { notebook }
  applied = order
  if (typeof value.now === 'number') clockGap = value.now - Date.now()
  const next = readAccount(value, typeof value.code === 'string' ? value.code : code)
  account.update(() => next)
  stored.update(() => notebook)
  return { notebook }
}

/** 마지막으로 서버에 적은 때. 순위를 새로 읽어야 하는지 안다. */
let writtenAt = 0
export const lastWrittenAt = (): number => writtenAt

let opening: Promise<Reply> | null = null

/** 이 기기에 공책이 없으면 서버에 만든다. 브라우저에만 있던 기록도 함께 옮긴다. */
async function ensure(name?: string): Promise<Reply> {
  const notebook = stored.read()
  if (account.read().code) return { notebook }
  const { records, added } = notebook
  const hasOld = records.length > 0 || added.length > 0
  opening ??= call('POST', '', {
    ...(name !== undefined && { name }),
    ...(hasOld && { notebook }),
  }).finally(() => {
    opening = null
  })
  return opening
}

/** 표지에 쓴 이름으로 공책을 편다. */
export async function openNotebook(name: string): Promise<Reply> {
  const isNew = !account.read().code
  const opened = await ensure(name)
  if (isNew || 'problem' in opened || opened.notebook.name === name) return opened
  return send({ type: 'rename', name })
}

/** 서버에 적고, 서버가 돌려준 공책으로 바꾼다. */
export async function send(action: Action): Promise<Reply> {
  const opened = await ensure()
  if ('problem' in opened) return opened
  const reply = await call('PATCH', account.read().code, action)
  if ('notebook' in reply) {
    writtenAt = Date.now()
    if (trades.includes(action.type)) forgetGlance()
  }
  // 적혔는데 답만 못 받았을 수 있다. 두 번 적지 않도록 서버의 공책을 다시 읽는다.
  if ('problem' in reply && reply.problem === OFFLINE) {
    const latest = await refresh()
    if (latest) return { problem: `${OFFLINE} 적기 전에 일지를 먼저 확인해 주세요.` }
  }
  return reply
}

/** 서버의 공책을 다시 읽는다. 닿지 못하면 false. */
export async function refresh(): Promise<boolean> {
  const { code } = account.read()
  return !code || 'notebook' in (await call('GET', code))
}

/** 다른 기기에서 쓰던 공책으로 바꾼다. */
export async function switchNotebook(text: string): Promise<Reply> {
  const code = readCode(text)
  if (!code) return { problem: '코드는 스물두 자리예요. 빠진 글자가 없는지 봐 주세요.' }
  return call('GET', formatCode(code))
}

/** 공책과, 뉴스와 라운지에 남긴 것을 모두 지운다. 지우지 못했으면 까닭을 준다. */
export async function eraseNotebook(): Promise<string> {
  const { code } = account.read()
  if (code) {
    const reply = await ask('/api/notebook', { method: 'DELETE' })
    if ('problem' in reply) return reply.problem
  }
  // 지우는 사이에 온 답이 지운 공책을 되살리지 않게 한다.
  sent += 1
  applied = sent
  account.update(() => noAccount)
  stored.update(() => createNotebook())
  forgetLooks()
  return ''
}

interface Asking {
  method?: 'GET' | 'PATCH' | 'DELETE'
  body?: unknown
  /** 모두에게 같은 답을 받을지. 코드를 보내지 않아야 Vercel이 대신 답할 수 있다. */
  isShared?: boolean
}

/** 공책 말고 다른 것을 읽거나 바꾼다. */
async function ask(
  path: string,
  { method = 'GET', body, isShared = false }: Asking = {},
): Promise<{ value: unknown } | { problem: string }> {
  const { code } = account.read()
  try {
    const response = await fetch(path, {
      method,
      headers: {
        ...(code && !isShared && { Authorization: `Bearer ${code}` }),
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
      },
      signal: AbortSignal.timeout(15_000),
      ...(body !== undefined && { body: JSON.stringify(body) }),
    })
    const value: unknown = await response.json()
    if (response.ok) return { value }
    if (isObject(value) && typeof value.problem === 'string') return { problem: value.problem }
  } catch {
    // 아래에서 닿지 못했다고 알린다.
  }
  return { problem: OFFLINE }
}

/** 공책이 없으면 만든 뒤 바꾼다. */
async function askChange(
  path: string,
  body: unknown,
): Promise<{ value: unknown } | { problem: string }> {
  const opened = await ensure()
  return 'problem' in opened ? opened : ask(path, { method: 'PATCH', body })
}

export interface CheckList {
  people: PersonSummary[]
  doubts: Doubt[]
  reported: Reported[]
  /** 글쓰기를 막은 사람 */
  muted: { id: string; name: string }[]
}

/** 운영자가 확인할 것을 모두 읽는다. */
export async function callCheckList(): Promise<CheckList | { problem: string }> {
  const reply = await ask('/api/check')
  if ('problem' in reply) return reply
  const value = isObject(reply.value) ? reply.value : {}
  return {
    people: readSummaries(value.people),
    doubts: readDoubts(value.doubts),
    reported: readReported(value.reported),
    muted: Array.isArray(value.muted)
      ? value.muted.flatMap((one: unknown) =>
          isObject(one) && typeof one.id === 'string' && typeof one.name === 'string'
            ? [{ id: one.id, name: one.name }]
            : [],
        )
      : [],
  }
}

export type CheckAction =
  | { type: 'judge'; id: string; records: number[]; verdict: Verdict }
  | { type: 'mute'; id: string; isMuted: boolean }

/** 운영자가 한 사람의 판 거래를 모두 읽거나, 확인한 것을 적고 다시 읽는다. */
export async function callPerson(
  asked: { id: string } | CheckAction,
): Promise<{ person: Person } | { problem: string }> {
  const reply = await ('type' in asked
    ? ask('/api/check', { method: 'PATCH', body: asked })
    : ask(`/api/check?id=${encodeURIComponent(asked.id)}`))
  if ('problem' in reply) return reply
  const person = readPerson(reply.value)
  return person ? { person } : { problem: OFFLINE }
}

/** 뉴스를 모두 읽거나, 하트나 댓글을 바꾸고 그 뉴스 하나를 다시 받는다. */
export async function callNews(
  action?: NewsAction,
): Promise<{ articles: Article[] } | { problem: string }> {
  const reply = await (action ? askChange('/api/news', action) : ask('/api/news'))
  return 'problem' in reply ? reply : { articles: readArticles(reply.value) }
}

/** 라운지의 글을 읽는다. `before`를 주면 그 쪽부터 더 오래된 글 */
export async function readLounge(before?: number): Promise<LoungePage | { problem: string }> {
  const query = before === undefined ? '' : `?before=${String(before)}`
  const reply = await ask(`/api/lounge${query}`, { isShared: true })
  return 'problem' in reply ? reply : readLoungePage(reply.value)
}

/** 라운지에 쓰거나, 글을 지우거나 신고하고, 바뀐 글 하나를 받는다. */
export async function callLounge(action: LoungeAction): Promise<LoungePage | { problem: string }> {
  const reply = await askChange('/api/lounge', action)
  return 'problem' in reply ? reply : readLoungePage(reply.value)
}

export function stocksOf(notebook: Notebook): Stock[] {
  return [...notebook.added, ...defaultStocks]
}

export function nameOf(notebook: Notebook, symbol: string): string {
  return stocksOf(notebook).find((stock) => stock.symbol === symbol)?.name ?? codeOf(symbol)
}

/** 서버 시계로 본 지금 시각 */
export function nowText(): string {
  return koreanTime(Date.now() + clockGap)
}
