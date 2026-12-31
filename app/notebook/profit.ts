/** 팔기 전까지, 가진 주식이 산 가격보다 얼마나 올랐는지 */
import { type Looks, printOf } from './looks.ts'
import {
  addRecord,
  type Draft,
  type Holding,
  isObject,
  lastPriceOf,
  type Notebook,
  readLedger,
  type TradeRecord,
  wonOf,
} from './records.ts'
import { currencyOf } from './stocks.ts'

/** TradingView는 계산식 하나에 종목을 열 개까지 받는다. */
export const FORMULA_MAX = 10

/** `1e-7`처럼 줄여 쓰지 않은 소수 */
function plain(value: number): string {
  return value.toFixed(12).replace(/\.?0+$/, '')
}

/**
 * 지금 수익률(%)을 계산하게 하는 TradingView 계산식. 예: `NASDAQ:AAPL*0.5-100`
 * 계산은 TradingView가 하고 자기 위젯에만 보여 준다. 이 앱은 그 값을 읽지 못한다.
 */
export function percentFormula(holdings: Holding[], rate: number): string {
  const cost = holdings.reduce((sum, holding) => sum + holding.cost, 0)
  return formulaOf(holdings, (rate * 100) / cost, 100)
}

/** 지금 팔면 버는 돈을 만 원 단위로 계산하게 하는 식 */
export function wonFormula(holdings: Holding[], rate: number): string {
  const cost = holdings.reduce((sum, holding) => sum + holding.cost, 0)
  return formulaOf(holdings, rate / 10_000, cost / 10_000)
}

function formulaOf(holdings: Holding[], perShare: number, paid: number): string {
  const parts = holdings.map(({ symbol, quantity }) => `${symbol}*${plain(quantity * perShare)}`)
  return `${parts.join('+')}-${plain(paid)}`
}

export interface Gain {
  /** 버는 원 */
  profit: number
  ratio: number
}

/** 가진 것을 이 가격에 모두 팔면 얼마나 버는지 */
export function gainOf({ quantity, cost }: Holding, price: number, rate: number): Gain {
  const profit = wonOf({ price, rate, quantity }) - cost
  return { profit, ratio: profit / cost }
}

/** 적으려는 대로 팔면 얼마나 버는지. 먼저 산 것부터 판다. 팔 수 없으면 null */
export function gainOfSelling(notebook: Notebook, draft: Draft): Gain | null {
  const next = addRecord(notebook, draft)
  const id = next?.records.at(-1)?.id
  const own = next ? readLedger(next).closings.filter(({ sell }) => sell.id === id) : []
  const cost = own.reduce((sum, closing) => sum + closing.cost, 0)
  const profit = own.reduce((sum, closing) => sum + closing.profit, 0)
  return cost > 0 ? { profit, ratio: profit / cost } : null
}

/** 수익률 표와 그래프에 나오는 미국 주식. 너무 많으면 많이 산 것만 */
export function drawnOf(holdings: Holding[]): Holding[] {
  return holdings
    .filter(({ symbol }) => currencyOf(symbol) === 'USD')
    .toSorted((a, b) => b.cost - a.cost)
    .slice(0, FORMULA_MAX)
}

/** 마지막에 적거나 확인한 가격과 지금 환율로 본 원 가치 */
export function valueOf(
  { symbol, quantity, cost, rate }: Holding,
  records: TradeRecord[],
  looks: Looks,
  dollar: number | undefined,
): number {
  const last = lastPriceOf(records, symbol, looks.prices[symbol])
  if (!last) return cost
  const won = currencyOf(symbol) === 'USD' ? (dollar ?? rate) : 1
  return wonOf({ price: last.price, rate: won, quantity })
}

export interface Standing {
  /** 가진 주식의 지금 가치와 산 돈. 원 */
  value: number
  cost: number
  /** 미국 주식의 수익률을 적었는지. none은 미국 주식이 없음 */
  basis: 'glance' | 'unknown' | 'none'
  /** 적은 때와 적은 수익률(%) */
  at: string | null
  percent: number | null
}

/** 가진 주식이 산 돈보다 얼마나 늘었는지. 적은 뒤에 사고팔았으면 적지 않은 것으로 본다. */
export function standingOf(
  holdings: Holding[],
  records: TradeRecord[],
  looks: Looks,
  dollar: number | undefined,
): Standing {
  const drawn = drawnOf(holdings)
  const cost = holdings.reduce((sum, holding) => sum + holding.cost, 0)
  const isFresh = looks.glance?.holdings === printOf(holdings)
  const glance = drawn.length > 0 && isFresh ? looks.glance : null

  const paid = drawn.reduce((sum, holding) => sum + holding.cost, 0)
  const rest = glance ? holdings.filter((holding) => !drawn.includes(holding)) : holdings
  const value =
    (glance ? Math.round(paid * (1 + glance.percent / 100)) : 0) +
    rest.reduce((sum, holding) => sum + valueOf(holding, records, looks, dollar), 0)
  return {
    value,
    cost,
    basis: glance ? 'glance' : drawn.length > 0 ? 'unknown' : 'none',
    at: glance?.at ?? null,
    percent: glance?.percent ?? null,
  }
}

/** 표와 그래프의 미국 시세는 15분 늦다. 그만큼 지나면 새 숫자가 나와 있다. */
const STALE_MS = 15 * 60 * 1000

export function isStale(at: string, now: string): boolean {
  return Date.parse(`${now}Z`) - Date.parse(`${at}Z`) >= STALE_MS
}

/** 내 주식에서 확인하고 파는 쪽지로 가져가는 가격 */
export interface BroughtPrice {
  price: number
  /** 확인한 때. 1970년부터의 밀리초 */
  checkedAt: number
}

/** 새로고침해도 주소에 딸려 남으므로, 오래된 가격은 쓰지 않는다. */
const FRESH_MS = 5 * 60 * 1000

export function readBrought(state: unknown, now: number): number | null {
  if (!isObject(state)) return null
  const { price, checkedAt } = state
  if (typeof price !== 'number' || !(price > 0) || typeof checkedAt !== 'number') return null
  return now - checkedAt < FRESH_MS ? price : null
}
