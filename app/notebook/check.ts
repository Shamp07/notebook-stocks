/** 운영자가 순위의 거래를 그래프와 견주어 보기 쉽게 정리한다. 시세는 쓰지 않고 적힌 기록끼리만 비교한다. */
import { closedSpanOf } from './marketHours.ts'
import { type Closing, isObject, type Notebook, readLedger, type TradeRecord } from './records.ts'
import { codeOf, defaultStocks, isSymbol } from './stocks.ts'

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
/** 하루 안에 이만큼 오른 가격으로 팔았으면 확인한다. */
const DAY_GAIN = 0.3
/** 얼마나 오래 가지고 있었든 이만큼 올랐으면 확인한다. */
const ANY_GAIN = 1
/** 시장이 쉬는 동안에는 가격이 이보다 달라질 수 없다. */
const CLOSED_GAP = 0.005
/** 다른 사람이 이 시간 안에 같은 종목을 적었으면 가격을 비교한다. */
const NEAR = 10 * MINUTE
const NEAR_GAP = 0.03
/** 이만큼 비슷하면 서로 맞는 것으로 본다. */
const NEAR_SAME = 0.01

export type Verdict = 'new' | 'verified' | 'excluded'

export interface CheckTrade extends Pick<
  TradeRecord,
  'id' | 'side' | 'at' | 'price' | 'rate' | 'quantity'
> {
  state: Verdict
  /** 비슷한 시각에 비슷한 가격을 적은 다른 사람 수 */
  agree: number
}

/** 판 거래 하나와, 그때 판 주식을 산 거래들. 순위의 이익은 이 묶음에서 생긴다. */
export interface Sale {
  /** 판 거래의 id */
  id: number
  symbol: string
  stock: string
  /** 산 것부터 판 것까지 */
  trades: CheckTrade[]
  profit: number
  /** 그중 순위에 들어간 이익. 뺀 거래의 몫은 세지 않는다. */
  counted: number
  state: Verdict
  /** 확인해 볼 까닭 */
  doubts: string[]
}

export interface Person {
  id: string
  name: string
  /** 순위에 쓰는 이익 */
  profit: number
  isMuted: boolean
  /** 볼 까닭이 있는 것부터, 이익이 큰 차례로 */
  sales: Sale[]
}

/** 순위를 확인할 사람 목록의 한 줄 */
export interface PersonSummary extends Omit<Person, 'sales'> {
  /** 아직 보지 않은, 이익을 낸 거래 수 */
  left: number
  /** 그중 수상한 거래 수 */
  doubtful: number
  /** 이익 가운데 확인한 만큼. 0부터 1까지 */
  share: number
}

/** 수상한 거래를 모은 목록의 한 줄 */
export interface Doubt extends Pick<Sale, 'id' | 'stock' | 'counted' | 'doubts'> {
  owner: string
  name: string
}

export interface CheckSource {
  id: string
  notebook: Notebook
  excluded: number[]
  verified: number[]
  isMuted: boolean
}

const timeOf = ({ at }: Pick<TradeRecord, 'at'>): number => Date.parse(`${at}Z`)
const percent = (ratio: number): string => `${String(Math.round(ratio * 100))}%`

/** 뺀 거래가 낀 손익은 세지 않는다. */
export function countedProfit(notebook: Notebook, excluded: number[]): number {
  return readLedger(notebook)
    .closings.filter(({ buy, sell }) => !excluded.includes(buy.id) && !excluded.includes(sell.id))
    .reduce((sum, { profit }) => sum + profit, 0)
}

/** 손해 본 거래는 순위를 올리지 않으므로 볼 필요가 없다. */
export const needsLook = ({ state, counted }: Sale): boolean => state === 'new' && counted > 0

function groupBy<T>(items: T[], keyOf: (item: T) => string | number): Map<string | number, T[]> {
  const groups = new Map<string | number, T[]>()
  for (const item of items) {
    const key = keyOf(item)
    const group = groups.get(key)
    if (group) group.push(item)
    else groups.set(key, [item])
  }
  return groups
}

const sumOf = (closings: Closing[]): number => closings.reduce((sum, { profit }) => sum + profit, 0)

/** 산 거래 하나와 판 거래 하나에서 수상한 점 */
function doubtsOf({ buy, sell }: Closing): string[] {
  const gain = sell.price / buy.price - 1
  const span = closedSpanOf(sell.symbol, sell.at)
  if (
    span !== null &&
    span === closedSpanOf(buy.symbol, buy.at) &&
    Math.abs(gain) > CLOSED_GAP &&
    timeOf(sell) - timeOf(buy) < 4 * DAY
  ) {
    return ['시장이 쉬는 동안 가격이 달라졌어요']
  }
  if (timeOf(sell) - timeOf(buy) <= DAY && gain >= DAY_GAIN) {
    return [`하루 안에 ${percent(gain)} 올랐어요`]
  }
  return gain >= ANY_GAIN ? [`산 가격보다 ${percent(gain)} 올랐어요`] : []
}

/** 가격을 견주어 볼 만한 거래. 운영자가 뺀 거래와, 그것과 함께 손익이 난 거래는 믿지 않는다. */
function trustedOf({ notebook, excluded }: CheckSource): TradeRecord[] {
  if (excluded.length === 0) return notebook.records
  const odd = new Set(
    readLedger(notebook)
      .closings.filter(({ buy, sell }) => excluded.includes(buy.id) || excluded.includes(sell.id))
      .flatMap(({ buy, sell }) => [buy.id, sell.id]),
  )
  return notebook.records.filter(({ id }) => !odd.has(id))
}

interface Price {
  time: number
  price: number
}

/** 가격을 견주어 볼 다른 사람. 종목마다 적은 가격을 시각 차례로 늘어놓는다. */
export interface Peer {
  id: string
  prices: Map<string | number, Price[]>
}

export function peerOf(source: CheckSource): Peer {
  const prices = new Map<string | number, Price[]>()
  for (const [symbol, records] of groupBy(trustedOf(source), (record) => record.symbol)) {
    const list = records.map((record) => ({ time: timeOf(record), price: record.price }))
    prices.set(
      symbol,
      list.toSorted((a, b) => a.time - b.time),
    )
  }
  return { id: source.id, prices }
}

/** `time`에 가장 가까운 가격. 십 분보다 멀면 없음 */
function nearest(prices: Price[], time: number): Price | null {
  let [low, high] = [0, prices.length]
  while (low < high) {
    const middle = (low + high) >> 1
    if ((prices[middle]?.time ?? 0) < time) low = middle + 1
    else high = middle
  }
  const [before, after] = [prices[low - 1], prices[low]]
  const far = (one: Price | undefined) => (one ? Math.abs(one.time - time) : Infinity)
  const closest = far(before) <= far(after) ? before : after
  return closest && far(closest) <= NEAR ? closest : null
}

/** 한 사람의 판 거래를 모두 정리한다. */
export function checkPerson(source: CheckSource, peers: Peer[]): Person {
  const { id, notebook, excluded, verified, isMuted } = source
  const { closings } = readLedger(notebook)
  const stocks = [...notebook.added, ...defaultStocks]
  const others = peers.filter((peer) => peer.id !== id)
  const out = new Set(excluded)
  const seen = new Set(verified)

  /** 다른 사람마다 가장 가까운 시각에 적은 가격과의 차이 */
  const gapsOf = (record: TradeRecord): number[] =>
    others.flatMap(({ prices }) => {
      const closest = nearest(prices.get(record.symbol) ?? [], timeOf(record))
      return closest ? [Math.abs(record.price / closest.price - 1)] : []
    })

  const stateOf = (record: number): Verdict => {
    if (out.has(record)) return 'excluded'
    return seen.has(record) ? 'verified' : 'new'
  }

  const sales = [...groupBy(closings, ({ sell }) => sell.id).values()].flatMap((own): Sale[] => {
    const [first] = own
    if (!first) return []
    const { sell } = first
    const doubts = own.flatMap(doubtsOf)
    let widest = 0
    const trades = [...own.map(({ buy }) => buy), sell].map((record): CheckTrade => {
      const { side, at, price, rate, quantity } = record
      const gaps = gapsOf(record)
      widest = Math.max(widest, ...gaps)
      return {
        id: record.id,
        side,
        at,
        price,
        rate,
        quantity,
        state: stateOf(record.id),
        agree: gaps.filter((one) => one <= NEAR_SAME).length,
      }
    })
    if (widest >= NEAR_GAP) {
      doubts.push(`비슷한 때 다른 사람이 적은 가격과 ${percent(widest)}까지 달라요`)
    }
    const isIn = ({ buy }: Closing): boolean => stateOf(buy.id) !== 'excluded'
    const kept = stateOf(sell.id) === 'excluded' ? [] : own.filter(isIn)
    const isSeen =
      stateOf(sell.id) === 'verified' && kept.every(({ buy }) => stateOf(buy.id) === 'verified')
    return [
      {
        id: sell.id,
        symbol: sell.symbol,
        stock: stocks.find(({ symbol }) => symbol === sell.symbol)?.name ?? codeOf(sell.symbol),
        trades,
        profit: sumOf(own),
        counted: sumOf(kept),
        state: kept.length === 0 ? 'excluded' : isSeen ? 'verified' : 'new',
        doubts: [...new Set(doubts)],
      },
    ]
  })

  return {
    id,
    name: notebook.name,
    profit: countedProfit(notebook, excluded),
    isMuted,
    sales: sales.toSorted(
      (a, b) =>
        Number(b.doubts.length > 0) - Number(a.doubts.length > 0) ||
        b.profit - a.profit ||
        a.id - b.id,
    ),
  }
}

export function summaryOf({ sales, ...person }: Person): PersonSummary {
  const gains = sales.filter(({ counted }) => counted > 0)
  const total = gains.reduce((sum, { counted }) => sum + counted, 0)
  const left = sales.filter(needsLook)
  const unseen = left.reduce((sum, { counted }) => sum + counted, 0)
  return {
    ...person,
    left: left.length,
    doubtful: left.filter(({ doubts }) => doubts.length > 0).length,
    share: total > 0 ? 1 - unseen / total : 1,
  }
}

/** 맞다고 한 거래를 화면에 먼저 옮긴다. 서버의 답이 오면 그것으로 바꾼다. */
export function withVerified(person: Person, records: number[]): Person {
  const seen = new Set(records)
  const sales = person.sales.map((sale) => {
    const trades = sale.trades.map((trade) =>
      trade.state === 'new' && seen.has(trade.id)
        ? { ...trade, state: 'verified' as const }
        : trade,
    )
    const isSeen = sale.state === 'new' && trades.every(({ state }) => state !== 'new')
    return { ...sale, trades, state: isSeen ? ('verified' as const) : sale.state }
  })
  return { ...person, sales }
}

/** 이익이 큰 것부터 몇 건을 더 보면 이익의 `goal`만큼을 확인하게 되는지 */
export function looksUntil(sales: Sale[], goal: number): number {
  const total = sales.reduce((sum, { counted }) => sum + Math.max(0, counted), 0)
  const left = sales.filter(needsLook).toSorted((a, b) => b.counted - a.counted)
  let seen = total - left.reduce((sum, { counted }) => sum + counted, 0)
  let count = 0
  for (const { counted } of left) {
    if (seen >= total * goal) break
    seen += counted
    count += 1
  }
  return count
}

/** 아직 보지 않은 수상한 거래 */
export function doubtsIn({ id: owner, name, sales }: Person): Doubt[] {
  return sales
    .filter((sale) => needsLook(sale) && sale.doubts.length > 0)
    .map(({ id, stock, counted, doubts }) => ({ owner, name, id, stock, counted, doubts }))
}

const isVerdict = (value: unknown): value is Verdict =>
  value === 'new' || value === 'verified' || value === 'excluded'

const isTexts = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((text) => typeof text === 'string')

function isTrade(value: unknown): value is CheckTrade {
  return (
    isObject(value) &&
    typeof value.id === 'number' &&
    (value.side === 'buy' || value.side === 'sell') &&
    typeof value.at === 'string' &&
    typeof value.price === 'number' &&
    typeof value.rate === 'number' &&
    typeof value.quantity === 'number' &&
    typeof value.agree === 'number' &&
    isVerdict(value.state)
  )
}

function isSale(value: unknown): value is Sale {
  return (
    isObject(value) &&
    typeof value.id === 'number' &&
    typeof value.symbol === 'string' &&
    isSymbol(value.symbol) &&
    typeof value.stock === 'string' &&
    Array.isArray(value.trades) &&
    value.trades.every(isTrade) &&
    typeof value.profit === 'number' &&
    typeof value.counted === 'number' &&
    isVerdict(value.state) &&
    isTexts(value.doubts)
  )
}

function readBase(value: unknown): Omit<Person, 'sales'> | null {
  if (!isObject(value)) return null
  const { id, name, profit, isMuted } = value
  if (typeof id !== 'string' || typeof name !== 'string' || typeof profit !== 'number') return null
  return { id, name, profit, isMuted: isMuted === true }
}

/** 서버가 보낸 것에서 모양이 맞는 것만 읽는다. */
export function readPerson(value: unknown): Person | null {
  const base = readBase(value)
  if (!base || !isObject(value) || !Array.isArray(value.sales)) return null
  return { ...base, sales: value.sales.filter(isSale) }
}

export function readSummaries(value: unknown): PersonSummary[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((one: unknown) => {
    const base = readBase(one)
    if (!base || !isObject(one)) return []
    const { left, doubtful, share } = one
    if (typeof left !== 'number' || typeof doubtful !== 'number') return []
    return typeof share === 'number' ? [{ ...base, left, doubtful, share }] : []
  })
}

export function readDoubts(value: unknown): Doubt[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((one: unknown) => {
    if (!isObject(one)) return []
    const { owner, name, id, stock, counted, doubts } = one
    if (typeof owner !== 'string' || typeof name !== 'string' || typeof id !== 'number') return []
    if (typeof stock !== 'string' || typeof counted !== 'number' || !isTexts(doubts)) return []
    return [{ owner, name, id, stock, counted, doubts }]
  })
}
