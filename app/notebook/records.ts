/**
 * 사용자가 그래프를 보고 직접 적은 매매 기록.
 * 돈, 보유 주식, 손익은 저장하지 않고 기록을 시간순으로 다시 읽어 계산한다.
 * 지갑은 원 하나다. 미국 주식은 사고판 때의 환율로 원으로 바꾼다.
 * 팔 때는 먼저 산 것부터 판 것으로 본다.
 */
import { currencyOf, isSymbol, marketOf, type Stock } from './stocks.ts'

export const START_CASH = 10_000_000

/**
 * 첫 버전(2026-12-30)에는 1만 달러 지갑이 따로 있었고 환율을 적지 않았다.
 * 그때 적은 미국 주식은 그날의 환율로 바꾼다.
 */
const V1_USD_CASH = 10_000
const V1_RATE = 1334.37
export const MEMO_MAX = 300
export const NAME_MAX = 12

export type Side = 'buy' | 'sell'

export const reasons: Record<Side, string[]> = {
  buy: ['많이 떨어져서', '오르는 중이라서', '뉴스를 보고', '오래 가져가려고', '그냥 느낌으로'],
  sell: ['목표만큼 올라서', '더 떨어질까 봐', '뉴스를 보고', '다른 걸 사려고', '그냥 느낌으로'],
}

export interface TradeRecord {
  id: number
  symbol: string
  side: Side
  /** 서버가 적은 한국 시각. `2027-01-05T10:30:15`. 예전 기록에는 초가 없다. */
  at: string
  /** 1주 가격. 국내는 원, 미국은 달러 */
  price: number
  /** 1달러에 몇 원인지. 국내 주식은 1 */
  rate: number
  /** 미국 주식은 소수점으로도 산다. */
  quantity: number
  reason: string
  memo: string
}

export type Draft = Omit<TradeRecord, 'id'>

export interface PriceNote {
  price: number
  at: string
}

/** 가진 미국 주식을 합친 수익률 그래프에서 보고 적은 숫자 */
export interface Glance {
  percent: number
  at: string
}

export interface Notebook {
  version: 2
  name: string
  /** 처음에 가지고 시작한 원 */
  start: number
  records: TradeRecord[]
  /** 내 주식에서 그래프를 보고 확인한 지금 가격 */
  prices: Record<string, PriceNote>
  /** 미국 주식을 사거나 팔면 산 돈이 달라지므로 지운다. */
  glance: Glance | null
  /** 직접 추가한 종목 */
  added: Stock[]
}

/** 산 기록 하나와 판 기록 하나가 만난 부분. 금액은 원 */
export interface Closing {
  buy: TradeRecord
  sell: TradeRecord
  quantity: number
  cost: number
  profit: number
}

interface Lot {
  record: TradeRecord
  left: number
  /** 남은 주식을 사는 데 쓴 원 */
  cost: number
}

export interface Holding {
  symbol: string
  quantity: number
  cost: number
  /** 마지막으로 살 때의 환율 */
  rate: number
  /** 남은 주식을 1주에 평균 얼마에 샀는지. 국내는 원, 미국은 달러 */
  average: number
}

export interface Ledger {
  cash: number
  holdings: Holding[]
  closings: Closing[]
  /** 어느 시점에도 돈이나 주식이 모자라지 않으면 true */
  isValid: boolean
}

export function createNotebook(): Notebook {
  return {
    version: 2,
    name: '',
    start: START_CASH,
    records: [],
    prices: {},
    glance: null,
    added: [],
  }
}

/** 가격은 센트까지 맞춘다. */
export function toMoney(value: number): number {
  return Math.round(value * 100) / 100
}

/** 덧셈과 뺄셈에서 생기는 소수 오차를 지운다. */
function tidyShares(value: number): number {
  return Math.round(value * 1e8) / 1e8
}

/** 살 수 있게 내린 주식 수. 국내는 한 주씩, 미국은 소수점 여덟째 자리까지 */
export function floorShares(value: number, symbol: string): number {
  if (marketOf(symbol) === 'kr') return Math.floor(value + 1e-9)
  return Math.floor(value * 1e8) / 1e8
}

/** 그 거래에 오간 원 */
export function wonOf({ price, rate, quantity }: Pick<TradeRecord, 'price' | 'rate' | 'quantity'>) {
  return Math.round(price * rate * quantity)
}

export function sortRecords(records: TradeRecord[]): TradeRecord[] {
  return records.toSorted((a, b) => (a.at === b.at ? a.id - b.id : a.at < b.at ? -1 : 1))
}

export function readLedger({ start, records }: Pick<Notebook, 'start' | 'records'>): Ledger {
  let cash = start
  const lots = new Map<string, Lot[]>()
  const closings: Closing[] = []
  let isValid = true

  for (const record of sortRecords(records)) {
    const own = lots.get(record.symbol) ?? []
    lots.set(record.symbol, own)

    if (record.side === 'buy') {
      cash -= wonOf(record)
      own.push({ record, left: record.quantity, cost: wonOf(record) })
      if (cash < 0) isValid = false
      continue
    }

    cash += wonOf(record)
    let rest = record.quantity
    let income = wonOf(record)
    for (const lot of own) {
      const quantity = Math.min(rest, lot.left)
      if (quantity === 0) continue
      // 나눈 금액을 모두 더하면 처음 금액과 같도록 마지막 조각은 남은 만큼으로 한다.
      const cost = quantity === lot.left ? lot.cost : Math.round((lot.cost * quantity) / lot.left)
      const part = quantity === rest ? income : Math.round((income * quantity) / rest)
      lot.left = tidyShares(lot.left - quantity)
      lot.cost -= cost
      rest = tidyShares(rest - quantity)
      income -= part
      closings.push({ buy: lot.record, sell: record, quantity, cost, profit: part - cost })
    }
    if (rest > 0) isValid = false
  }

  const holdings = [...lots].flatMap(([symbol, own]) => {
    const quantity = tidyShares(own.reduce((sum, lot) => sum + lot.left, 0))
    const cost = own.reduce((sum, lot) => sum + lot.cost, 0)
    const rate = own.at(-1)?.record.rate ?? 1
    const paid = own.reduce((sum, lot) => sum + lot.record.price * lot.left, 0)
    return quantity > 0 ? [{ symbol, quantity, cost, rate, average: paid / quantity }] : []
  })
  return { cash, holdings, closings, isValid }
}

/**
 * `at`에 쓸 수 있는 돈이나 주식.
 * 지난 시각에 끼워 적을 때는 그 뒤의 기록이 이미 쓴 만큼을 뺀다.
 */
function lowestSince(
  records: TradeRecord[],
  at: string,
  start: number,
  changeOf: (record: TradeRecord) => number,
): number {
  let running = start
  let lowest = Infinity
  for (const record of sortRecords(records)) {
    if (record.at > at) lowest = Math.min(lowest, running)
    running = tidyShares(running + changeOf(record))
  }
  return Math.max(0, Math.min(lowest, running))
}

export function availableCash(
  { start, records }: Pick<Notebook, 'start' | 'records'>,
  at: string,
): number {
  return lowestSince(records, at, start, (record) =>
    record.side === 'buy' ? -wonOf(record) : wonOf(record),
  )
}

export function availableShares(records: TradeRecord[], symbol: string, at: string): number {
  return lowestSince(records, at, 0, (record) => {
    if (record.symbol !== symbol) return 0
    return record.side === 'buy' ? record.quantity : -record.quantity
  })
}

function tidy<T extends Draft>(draft: T): T {
  return { ...draft, memo: draft.memo.trim().slice(0, MEMO_MAX) }
}

function withRecords(notebook: Notebook, records: TradeRecord[]): Notebook | null {
  const next = { ...notebook, records }
  return readLedger(next).isValid ? next : null
}

function isDraft({ symbol, at, price, rate, quantity }: Draft): boolean {
  return (
    isSymbol(symbol) &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(at) &&
    Number.isFinite(price) &&
    price > 0 &&
    Number.isFinite(rate) &&
    (currencyOf(symbol) === 'USD' ? rate > 0 : rate === 1) &&
    Number.isFinite(quantity) &&
    (marketOf(symbol) === 'us' || Number.isInteger(quantity)) &&
    quantity > 0 &&
    wonOf({ price, rate, quantity }) >= 1
  )
}

/** 적은 뒤 이만큼 지나면 가격과 금액을 고치거나 지울 수 없다. */
export const LOCK_MINUTES = 5

/** 결과를 본 뒤 산 가격을 바꾸지 못하게 잠긴 기록인지 */
export function isLocked(record: TradeRecord, now: string): boolean {
  return Date.parse(`${now}Z`) - Date.parse(`${record.at}Z`) > LOCK_MINUTES * 60_000
}

/** 기록을 새로 적는다. 앞뒤 기록과 맞지 않으면 null. */
export function addRecord(notebook: Notebook, draft: Draft): Notebook | null {
  if (!isDraft(draft)) return null
  const id = Math.max(0, ...notebook.records.map((record) => record.id)) + 1
  return withRecords(notebook, [...notebook.records, { ...tidy(draft), id }])
}

/** 적은 지 얼마 안 된 기록을 고친다. 종목, 시각, 환율은 바뀌지 않는다. 잠겼거나 앞뒤 기록과 맞지 않으면 null. */
export function changeRecord(
  notebook: Notebook,
  id: number,
  draft: Omit<Draft, 'symbol' | 'at' | 'rate'>,
  now: string,
): Notebook | null {
  const old = notebook.records.find((record) => record.id === id)
  if (!old || isLocked(old, now)) return null
  const { symbol, at, rate } = old
  const next = { ...tidy({ ...draft, symbol, at, rate }), id }
  if (!isDraft(next)) return null
  return withRecords(
    notebook,
    notebook.records.map((record) => (record.id === id ? next : record)),
  )
}

/** 이유와 메모는 언제든 고칠 수 있다. */
export function changeMemo(
  notebook: Notebook,
  id: number,
  { reason, memo }: Pick<Draft, 'reason' | 'memo'>,
): Notebook {
  return {
    ...notebook,
    records: notebook.records.map((record) =>
      record.id === id ? tidy({ ...record, reason, memo }) : record,
    ),
  }
}

/** 기록을 지운다. 잠겼거나, 뒤에 판 기록이 남아 맞지 않게 되면 null. */
export function eraseRecord(notebook: Notebook, id: number, now: string): Notebook | null {
  const old = notebook.records.find((record) => record.id === id)
  if (!old || isLocked(old, now)) return null
  return withRecords(
    notebook,
    notebook.records.filter((record) => record.id !== id),
  )
}

/** 그 종목에 가장 최근에 적은 가격 */
export function lastPriceOf(notebook: Notebook, symbol: string): PriceNote | null {
  const own = sortRecords(notebook.records.filter((record) => record.symbol === symbol)).at(-1)
  const note = notebook.prices[symbol]
  if (!own) return note ?? null
  return note && note.at >= own.at ? note : { price: own.price, at: own.at }
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isRecord(value: unknown): value is TradeRecord {
  return (
    isObject(value) &&
    typeof value.id === 'number' &&
    typeof value.symbol === 'string' &&
    (value.side === 'buy' || value.side === 'sell') &&
    typeof value.at === 'string' &&
    typeof value.price === 'number' &&
    typeof value.rate === 'number' &&
    typeof value.quantity === 'number' &&
    typeof value.reason === 'string' &&
    typeof value.memo === 'string' &&
    isDraft({
      symbol: value.symbol,
      side: value.side,
      at: value.at,
      price: value.price,
      rate: value.rate,
      quantity: value.quantity,
      reason: value.reason,
      memo: value.memo,
    })
  )
}

function isStock(value: unknown): value is Stock {
  return (
    isObject(value) &&
    typeof value.symbol === 'string' &&
    isSymbol(value.symbol) &&
    typeof value.name === 'string'
  )
}

function readPrices(value: unknown): Record<string, PriceNote> {
  const prices: Record<string, PriceNote> = {}
  if (!isObject(value)) return prices
  for (const [symbol, note] of Object.entries(value)) {
    if (isObject(note) && typeof note.price === 'number' && typeof note.at === 'string') {
      prices[symbol] = { price: note.price, at: note.at }
    }
  }
  return prices
}

function readGlance(value: unknown): Glance | null {
  if (!isObject(value) || typeof value.percent !== 'number' || typeof value.at !== 'string') {
    return null
  }
  return { percent: value.percent, at: value.at }
}

/** 첫 버전의 공책을 원 지갑 하나로 옮긴다. 가지고 있던 달러도 원으로 바꿔 더한다. */
function upgrade(value: unknown): unknown {
  if (!isObject(value) || value.version !== 1 || !Array.isArray(value.records)) return value
  let hasUsd = false
  const records = value.records.map((record: unknown) => {
    if (!isObject(record) || typeof record.symbol !== 'string') return record
    const isUsd = currencyOf(record.symbol) === 'USD'
    hasUsd ||= isUsd
    return { ...record, rate: isUsd ? V1_RATE : 1 }
  })
  // 센트를 원으로 바꾸며 생기는 1원 안팎의 차이로 돈이 모자라지 않게 기록 수만큼 더한다.
  const start = START_CASH + (hasUsd ? Math.round(V1_USD_CASH * V1_RATE) + records.length : 0)
  return { ...value, version: 2, start, records }
}

export function parseNotebook(text: string | null): Notebook | null {
  if (text === null) return null
  try {
    const value = upgrade(JSON.parse(text))
    if (
      isObject(value) &&
      value.version === 2 &&
      typeof value.name === 'string' &&
      typeof value.start === 'number' &&
      Array.isArray(value.records) &&
      value.records.every(isRecord) &&
      Array.isArray(value.added) &&
      value.added.every(isStock)
    ) {
      const { name, start, records, added } = value
      const prices = readPrices(value.prices)
      const glance = readGlance(value.glance)
      return { version: 2, name, start, records, prices, glance, added }
    }
  } catch {
    // 깨진 기록은 없는 것으로 본다.
  }
  return null
}
