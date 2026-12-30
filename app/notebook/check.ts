/** 운영자가 그래프와 견주어 볼 거래를 고른다. 시세는 쓰지 않고 적힌 기록끼리만 비교한다. */
import { isObject, type Notebook, readLedger, type TradeRecord } from './records.ts'
import { codeOf, defaultStocks, isSymbol } from './stocks.ts'

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
/** 하루 안에 이만큼 오른 가격으로 팔았으면 확인한다. */
const DAY_GAIN = 0.3
/** 얼마나 오래 가지고 있었든 이만큼 올랐으면 확인한다. */
const ANY_GAIN = 1
/** 다른 사람이 이 시간 안에 같은 종목을 적었으면 가격을 비교한다. */
const NEAR = 10 * MINUTE
const NEAR_GAP = 0.03
/** 한 공책에서 보여 줄 거래 수 */
const ROWS = 40

export interface CheckRow extends Pick<
  TradeRecord,
  'id' | 'symbol' | 'side' | 'at' | 'price' | 'rate' | 'quantity'
> {
  stock: string
  /** 이 거래가 낀 손익. 원 */
  profit: number
  /** 확인해 볼 까닭 */
  doubts: string[]
  isExcluded: boolean
}

export interface CheckBook {
  id: string
  name: string
  /** 순위에 쓰는 이익 */
  profit: number
  rows: CheckRow[]
}

interface Source {
  id: string
  notebook: Notebook
  excluded: number[]
}

const timeOf = ({ at }: TradeRecord): number => Date.parse(`${at}Z`)
const percent = (ratio: number): string => `${String(Math.round(ratio * 100))}%`

/** 뺀 거래가 낀 손익은 세지 않는다. */
export function countedProfit(notebook: Notebook, excluded: number[]): number {
  return readLedger(notebook)
    .closings.filter(({ buy, sell }) => !excluded.includes(buy.id) && !excluded.includes(sell.id))
    .reduce((sum, { profit }) => sum + profit, 0)
}

function nameOf(notebook: Notebook, symbol: string): string {
  const stocks = [...notebook.added, ...defaultStocks]
  return stocks.find((stock) => stock.symbol === symbol)?.name ?? codeOf(symbol)
}

/** 순위에 영향을 주는 거래를, 볼 까닭이 있는 것부터 이익이 큰 차례로 늘어놓는다. */
export function checkBooks(sources: Source[]): CheckBook[] {
  return sources.map(({ id, notebook, excluded }) => {
    const { closings } = readLedger(notebook)
    const rows = new Map<number, CheckRow>()
    const others = sources.filter((source) => source.id !== id)

    const rowOf = (record: TradeRecord): CheckRow => {
      const found = rows.get(record.id)
      if (found) return found
      const { symbol, side, at, price, rate, quantity } = record
      const gaps = others.flatMap((other) =>
        other.notebook.records
          .filter((one) => one.symbol === symbol && Math.abs(timeOf(one) - timeOf(record)) <= NEAR)
          .map((one) => Math.abs(price / one.price - 1)),
      )
      const gap = Math.max(0, ...gaps)
      const row: CheckRow = {
        id: record.id,
        symbol,
        side,
        at,
        price,
        rate,
        quantity,
        stock: nameOf(notebook, symbol),
        profit: 0,
        doubts:
          gap >= NEAR_GAP ? [`비슷한 시각에 다른 사람이 적은 가격과 ${percent(gap)} 달라요`] : [],
        isExcluded: excluded.includes(record.id),
      }
      rows.set(record.id, row)
      return row
    }

    for (const { buy, sell, profit } of closings) {
      const gain = sell.price / buy.price - 1
      const isQuick = timeOf(sell) - timeOf(buy) <= DAY
      const doubt =
        isQuick && gain >= DAY_GAIN
          ? `하루 안에 ${percent(gain)} 올랐어요`
          : gain >= ANY_GAIN
            ? `산 가격보다 ${percent(gain)} 올랐어요`
            : null
      for (const row of [rowOf(buy), rowOf(sell)]) {
        row.profit += profit
        if (doubt && !row.doubts.includes(doubt)) row.doubts.push(doubt)
      }
    }

    const weigh = (row: CheckRow) => Number(row.isExcluded) * 2 + Number(row.doubts.length > 0)
    return {
      id,
      name: notebook.name,
      profit: countedProfit(notebook, excluded),
      rows: [...rows.values()]
        .toSorted((a, b) => weigh(b) - weigh(a) || b.profit - a.profit || a.id - b.id)
        .slice(0, ROWS),
    }
  })
}

function isRow(value: unknown): value is CheckRow {
  return (
    isObject(value) &&
    typeof value.id === 'number' &&
    typeof value.symbol === 'string' &&
    isSymbol(value.symbol) &&
    (value.side === 'buy' || value.side === 'sell') &&
    typeof value.at === 'string' &&
    typeof value.price === 'number' &&
    typeof value.rate === 'number' &&
    typeof value.quantity === 'number' &&
    typeof value.stock === 'string' &&
    typeof value.profit === 'number' &&
    Array.isArray(value.doubts) &&
    value.doubts.every((doubt) => typeof doubt === 'string') &&
    typeof value.isExcluded === 'boolean'
  )
}

/** 서버가 보낸 것에서 모양이 맞는 것만 읽는다. */
export function readCheckBooks(value: unknown): CheckBook[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((book: unknown) =>
    isObject(book) &&
    typeof book.id === 'string' &&
    typeof book.name === 'string' &&
    typeof book.profit === 'number' &&
    Array.isArray(book.rows)
      ? [{ id: book.id, name: book.name, profit: book.profit, rows: book.rows.filter(isRow) }]
      : [],
  )
}
