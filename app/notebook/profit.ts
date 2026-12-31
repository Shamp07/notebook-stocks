/** 팔기 전까지, 가진 주식이 산 가격보다 얼마나 올랐는지 */
import { type Holding, isObject, lastPriceOf, type Notebook, wonOf } from './records.ts'
import { currencyOf } from './stocks.ts'

/** TradingView는 계산식 하나에 종목을 열 개까지 받는다. */
export const FORMULA_MAX = 10

/** `1e-7`처럼 줄여 쓰지 않은 소수 */
function plain(value: number): string {
  return value.toFixed(12).replace(/\.?0+$/, '')
}

/**
 * 지금 수익률(%)을 그리게 하는 TradingView 계산식. 예: `NASDAQ:AAPL*0.5-100`
 * 계산은 TradingView가 하고 자기 그래프에만 그린다. 이 앱은 그 값을 읽지 못한다.
 */
export function profitFormula(holdings: Holding[], rate: number): string {
  const cost = holdings.reduce((sum, holding) => sum + holding.cost, 0)
  const parts = holdings.map(
    ({ symbol, quantity }) => `${symbol}*${plain((quantity * rate * 100) / cost)}`,
  )
  return `${parts.join('+')}-100`
}

export interface Gain {
  /** 지금 팔면 버는 원 */
  profit: number
  ratio: number
  /** 그중 주가만 움직인 비율 */
  byPrice: number
  /** 그중 환율만 움직인 비율. 국내 주식은 0 */
  byRate: number
}

/** 지금 가격과 환율로 팔면 얼마나 버는지 */
export function gainOf({ quantity, cost, average }: Holding, price: number, rate: number): Gain {
  const profit = wonOf({ price, rate, quantity }) - cost
  return {
    profit,
    ratio: profit / cost,
    byPrice: price / average - 1,
    byRate: (rate * average * quantity) / cost - 1,
  }
}

/** 수익률 그래프에 합쳐 그리는 미국 주식. 너무 많으면 많이 산 것만 */
export function drawnOf(holdings: Holding[]): Holding[] {
  return holdings
    .filter(({ symbol }) => currencyOf(symbol) === 'USD')
    .toSorted((a, b) => b.cost - a.cost)
    .slice(0, FORMULA_MAX)
}

/** 마지막에 적거나 확인한 가격과 지금 환율로 본 원 가치 */
export function valueOf(notebook: Notebook, holding: Holding, dollar: number | undefined): number {
  const { symbol, quantity, cost } = holding
  const last = lastPriceOf(notebook, symbol)
  if (!last) return cost
  const rate = currencyOf(symbol) === 'USD' ? (dollar ?? holding.rate) : 1
  return wonOf({ price: last.price, rate, quantity })
}

export interface Standing {
  /** 가진 주식의 지금 가치와 산 돈. 원 */
  value: number
  cost: number
  /**
   * 미국 주식이 지금 얼마인지 아는 방법.
   * glance는 그래프에서 보고 적은 수익률, price는 종목마다 확인한 가격,
   * unknown은 아직 모름, none은 미국 주식이 없음
   */
  basis: 'glance' | 'price' | 'unknown' | 'none'
  /** 적거나 확인한 때 */
  at: string | null
  /** 그래프에서 보고 적은 수익률(%) */
  percent: number | null
}

/** 가진 주식이 산 돈보다 얼마나 늘었는지. 적은 수익률과 확인한 가격 가운데 나중 것을 쓴다. */
export function standingOf(
  notebook: Notebook,
  holdings: Holding[],
  dollar: number | undefined,
): Standing {
  const drawn = drawnOf(holdings)
  const cost = holdings.reduce((sum, holding) => sum + holding.cost, 0)
  const { glance } = notebook
  const checked = drawn.flatMap(({ symbol }) => {
    const note = notebook.prices[symbol]
    return note && lastPriceOf(notebook, symbol) === note ? [note.at] : []
  })
  const oldest = checked.length === drawn.length ? (checked.toSorted()[0] ?? null) : null

  if (glance && drawn.length > 0 && !(oldest && oldest > glance.at)) {
    const paid = drawn.reduce((sum, holding) => sum + holding.cost, 0)
    const rest = holdings.filter((holding) => !drawn.includes(holding))
    const value =
      Math.round(paid * (1 + glance.percent / 100)) +
      rest.reduce((sum, holding) => sum + valueOf(notebook, holding, dollar), 0)
    return { value, cost, basis: 'glance', at: glance.at, percent: glance.percent }
  }

  const value = holdings.reduce((sum, holding) => sum + valueOf(notebook, holding, dollar), 0)
  if (drawn.length === 0) return { value, cost, basis: 'none', at: null, percent: null }
  return { value, cost, basis: oldest ? 'price' : 'unknown', at: oldest, percent: null }
}

/** 그래프의 미국 시세는 15분 늦다. 그만큼 지나면 새 숫자가 나와 있다. */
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
