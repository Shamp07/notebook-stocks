/** 공책에 할 수 있는 일. 브라우저가 보내고 서버가 확인한 뒤 적는다. */
import {
  addRecord,
  changeMemo,
  changeRecord,
  createNotebook,
  type Draft,
  eraseRecord,
  isLocked,
  isObject,
  LOCK_MINUTES,
  NAME_MAX,
  type Notebook,
  readLedger,
  toMoney,
} from './records.ts'
import { currencyOf, isSymbol, type Stock } from './stocks.ts'

export type Action =
  | { type: 'write'; draft: Omit<Draft, 'at'> }
  | { type: 'change'; id: number; draft: Omit<Draft, 'at' | 'symbol' | 'rate'> }
  | { type: 'memo'; id: number; reason: string; memo: string }
  | { type: 'erase'; id: number }
  | { type: 'price'; symbol: string; price: number }
  | { type: 'glance'; percent: number }
  | { type: 'add'; stock: Stock }
  | { type: 'rename'; name: string }
  | { type: 'reset' }

export type Result = { notebook: Notebook } | { problem: string }

const REASON_MAX = 40
const STOCK_NAME_MAX = 20
const ADDED_MAX = 100
const PERCENT_MAX = 1_000_000

/** 화면을 보는 사이에 환율이 바뀌었을 때. 화면은 새 환율을 받아 다시 계산한다. */
export const RATE_CHANGED = '환율이 새로 바뀌었어요. 금액을 다시 보고 한 번 더 적어 주세요.'

const wrong: Result = { problem: '보낸 내용이 올바르지 않아요.' }
const mismatch: Result = {
  problem: '돈이나 주식이 모자라거나, 뒤에 적은 거래와 맞지 않아요.',
}
const locked: Result = {
  problem: `적은 지 ${String(LOCK_MINUTES)}분이 지나 이유만 고칠 수 있어요.`,
}

export function tidyName(value: string): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX)
}

function readTrade(value: unknown) {
  if (!isObject(value)) return null
  const { side, price, quantity, reason, memo } = value
  if (side !== 'buy' && side !== 'sell') return null
  if (typeof price !== 'number' || typeof quantity !== 'number') return null
  if (typeof reason !== 'string' || typeof memo !== 'string') return null
  return {
    side,
    price: toMoney(price),
    quantity,
    reason: reason.slice(0, REASON_MAX),
    memo,
  } as const
}

/** 미국 주식의 거래가 바뀌면 전에 적은 합친 수익률은 맞지 않는다. */
function forget(notebook: Notebook, symbol: string): Notebook {
  return currencyOf(symbol) === 'USD' ? { ...notebook, glance: null } : notebook
}

interface Context {
  /** 서버의 지금 시각 */
  now: string
  /** 서버가 정한 지금 환율. 모르면 null */
  rate: number | null
}

/** 믿을 수 없는 입력을 확인하고 공책에 적는다. */
export function applyAction(notebook: Notebook, action: unknown, { now, rate }: Context): Result {
  if (!isObject(action)) return wrong

  if (action.type === 'write') {
    const trade = readTrade(action.draft)
    if (!trade || !isObject(action.draft)) return wrong
    const { symbol, rate: shown } = action.draft
    if (typeof symbol !== 'string' || !isSymbol(symbol) || typeof shown !== 'number') return wrong
    // 환율은 서버가 정한 것만 쓴다. 화면에 보인 것과 다르면 몇 주인지도 달라지므로 다시 보게 한다.
    if (currencyOf(symbol) === 'USD' && rate === null) {
      return { problem: '환율을 불러오지 못했어요. 잠시 뒤 다시 적어 주세요.' }
    }
    if (currencyOf(symbol) === 'USD' && shown !== rate) {
      return { problem: RATE_CHANGED }
    }
    const next = addRecord(notebook, { ...trade, symbol, rate: shown, at: now })
    return next ? { notebook: forget(next, symbol) } : mismatch
  }

  if (action.type === 'change' || action.type === 'memo' || action.type === 'erase') {
    const { id } = action
    const old = notebook.records.find((record) => record.id === id)
    if (!old) return { problem: '그 기록을 찾지 못했어요.' }
    if (action.type === 'memo') {
      const { reason, memo } = action
      if (typeof reason !== 'string' || typeof memo !== 'string') return wrong
      const change = { reason: reason.slice(0, REASON_MAX), memo }
      return { notebook: changeMemo(notebook, old.id, change) }
    }
    if (isLocked(old, now)) return locked
    const trade = action.type === 'change' ? readTrade(action.draft) : null
    if (action.type === 'change' && !trade) return wrong
    const next = trade
      ? changeRecord(notebook, old.id, trade, now)
      : eraseRecord(notebook, old.id, now)
    return next ? { notebook: forget(next, old.symbol) } : mismatch
  }

  if (action.type === 'glance') {
    const { percent } = action
    if (typeof percent !== 'number' || !(percent > -100 && percent <= PERCENT_MAX)) return wrong
    if (!readLedger(notebook).holdings.some(({ symbol }) => currencyOf(symbol) === 'USD')) {
      return { problem: '가지고 있는 미국 주식이 없어요.' }
    }
    return { notebook: { ...notebook, glance: { percent, at: now } } }
  }

  if (action.type === 'price') {
    const { symbol, price } = action
    if (typeof symbol !== 'string' || typeof price !== 'number') return wrong
    if (!Number.isFinite(price) || toMoney(price) <= 0) return wrong
    if (!readLedger(notebook).holdings.some((holding) => holding.symbol === symbol)) {
      return { problem: '지금 가지고 있는 주식이 아니에요.' }
    }
    const prices = { ...notebook.prices, [symbol]: { price: toMoney(price), at: now } }
    return { notebook: { ...notebook, prices } }
  }

  if (action.type === 'add') {
    if (!isObject(action.stock)) return wrong
    const { symbol, name } = action.stock
    if (typeof symbol !== 'string' || !isSymbol(symbol) || typeof name !== 'string') return wrong
    if (notebook.added.some((stock) => stock.symbol === symbol)) return { notebook }
    if (notebook.added.length >= ADDED_MAX) return { problem: '종목을 더 추가할 수 없어요.' }
    const stock = { symbol, name: name.trim().slice(0, STOCK_NAME_MAX) || symbol }
    return { notebook: { ...notebook, added: [stock, ...notebook.added] } }
  }

  if (action.type === 'rename' && typeof action.name === 'string') {
    return { notebook: { ...notebook, name: tidyName(action.name) } }
  }

  if (action.type === 'reset') {
    const { name, added } = notebook
    return { notebook: { ...createNotebook(), name, added } }
  }

  return wrong
}
