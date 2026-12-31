/** 팔기 전까지, 가진 주식이 산 가격보다 얼마나 올랐는지 */
import { type Holding, isObject, wonOf } from './records.ts'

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
