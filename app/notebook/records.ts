/**
 * 사용자가 그래프를 보고 직접 적은 매매 기록.
 * 돈, 보유 주식, 손익은 저장하지 않고 기록을 시간순으로 다시 읽어 계산한다.
 * 팔 때는 먼저 산 것부터 판 것으로 본다.
 */
import { type Currency, currencyOf, isSymbol, type Stock } from './stocks.ts'

export const START_CASH: Record<Currency, number> = { KRW: 10_000_000, USD: 10_000 }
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
  /** 사용자가 있는 곳의 시각. `2027-01-05T10:30` */
  at: string
  price: number
  quantity: number
  reason: string
  memo: string
}

export type Draft = Omit<TradeRecord, 'id'>

export interface PriceNote {
  price: number
  at: string
}

export interface Notebook {
  version: 1
  name: string
  records: TradeRecord[]
  /** 보유 종목 옆에 적어 둔 지금 가격 */
  prices: Record<string, PriceNote>
  /** 직접 추가한 종목 */
  added: Stock[]
}

/** 산 기록 하나와 판 기록 하나가 만난 부분 */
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
}

export interface Holding {
  symbol: string
  quantity: number
  cost: number
}

export interface Ledger {
  cash: Record<Currency, number>
  holdings: Holding[]
  closings: Closing[]
  /** 어느 시점에도 돈이나 주식이 모자라지 않으면 true */
  isValid: boolean
}

export function createNotebook(): Notebook {
  return { version: 1, name: '', records: [], prices: {}, added: [] }
}

/** 달러는 센트까지 맞춘다. */
export function toMoney(value: number): number {
  return Math.round(value * 100) / 100
}

export function sortRecords(records: TradeRecord[]): TradeRecord[] {
  return records.toSorted((a, b) => (a.at === b.at ? a.id - b.id : a.at < b.at ? -1 : 1))
}

export function readLedger(records: TradeRecord[]): Ledger {
  const cash = { ...START_CASH }
  const lots = new Map<string, Lot[]>()
  const closings: Closing[] = []
  let isValid = true

  for (const record of sortRecords(records)) {
    const currency = currencyOf(record.symbol)
    const amount = toMoney(record.price * record.quantity)
    const own = lots.get(record.symbol) ?? []
    lots.set(record.symbol, own)

    if (record.side === 'buy') {
      cash[currency] = toMoney(cash[currency] - amount)
      own.push({ record, left: record.quantity })
      if (cash[currency] < 0) isValid = false
      continue
    }

    cash[currency] = toMoney(cash[currency] + amount)
    let rest = record.quantity
    for (const lot of own) {
      const quantity = Math.min(rest, lot.left)
      if (quantity === 0) continue
      lot.left -= quantity
      rest -= quantity
      closings.push({
        buy: lot.record,
        sell: record,
        quantity,
        cost: toMoney(lot.record.price * quantity),
        profit: toMoney((record.price - lot.record.price) * quantity),
      })
    }
    if (rest > 0) isValid = false
  }

  const holdings = [...lots].flatMap(([symbol, own]) => {
    const quantity = own.reduce((sum, lot) => sum + lot.left, 0)
    const cost = toMoney(own.reduce((sum, lot) => sum + lot.left * lot.record.price, 0))
    return quantity > 0 ? [{ symbol, quantity, cost }] : []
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
    running = toMoney(running + changeOf(record))
  }
  return Math.max(0, Math.min(lowest, running))
}

export function availableCash(records: TradeRecord[], currency: Currency, at: string): number {
  return lowestSince(records, at, START_CASH[currency], (record) => {
    if (currencyOf(record.symbol) !== currency) return 0
    const amount = toMoney(record.price * record.quantity)
    return record.side === 'buy' ? -amount : amount
  })
}

export function availableShares(records: TradeRecord[], symbol: string, at: string): number {
  return lowestSince(records, at, 0, (record) => {
    if (record.symbol !== symbol) return 0
    return record.side === 'buy' ? record.quantity : -record.quantity
  })
}

function withRecords(notebook: Notebook, records: TradeRecord[]): Notebook | null {
  return readLedger(records).isValid ? { ...notebook, records } : null
}

function isDraft({ symbol, at, price, quantity }: Draft): boolean {
  return (
    isSymbol(symbol) &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at) &&
    Number.isFinite(price) &&
    price > 0 &&
    Number.isInteger(quantity) &&
    quantity > 0
  )
}

/** 기록을 적거나(id 없음) 고친다. 앞뒤 기록과 맞지 않으면 null. */
export function writeRecord(notebook: Notebook, draft: Draft, id?: number): Notebook | null {
  if (!isDraft(draft)) return null
  const clean = { ...draft, memo: draft.memo.trim().slice(0, MEMO_MAX) }
  if (id !== undefined) {
    return withRecords(
      notebook,
      notebook.records.map((record) => (record.id === id ? { ...clean, id } : record)),
    )
  }
  const nextId = Math.max(0, ...notebook.records.map((record) => record.id)) + 1
  return withRecords(notebook, [...notebook.records, { ...clean, id: nextId }])
}

/** 기록을 지운다. 뒤에 판 기록이 남아 맞지 않게 되면 null. */
export function eraseRecord(notebook: Notebook, id: number): Notebook | null {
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

function isObject(value: unknown): value is Record<string, unknown> {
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
    typeof value.quantity === 'number' &&
    typeof value.reason === 'string' &&
    typeof value.memo === 'string' &&
    isDraft({
      symbol: value.symbol,
      side: value.side,
      at: value.at,
      price: value.price,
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

export function parseNotebook(text: string | null): Notebook | null {
  if (text === null) return null
  try {
    const value: unknown = JSON.parse(text)
    if (
      isObject(value) &&
      value.version === 1 &&
      typeof value.name === 'string' &&
      Array.isArray(value.records) &&
      value.records.every(isRecord) &&
      Array.isArray(value.added) &&
      value.added.every(isStock)
    ) {
      const { name, records, added } = value
      return { version: 1, name, records, prices: readPrices(value.prices), added }
    }
  } catch {
    // 깨진 기록은 없는 것으로 본다.
  }
  return null
}
