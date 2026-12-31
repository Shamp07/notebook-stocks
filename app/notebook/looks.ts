/**
 * 그래프나 표에서 보고 적은 값. 금방 달라지는 것이라 서버에 보내지 않고 이 브라우저에만 둔다.
 * 다른 공책을 열면 섞이지 않도록 어느 공책에서 적었는지도 함께 적는다.
 */
import { createStored } from '../lib/createStored.ts'
import { type Holding, isObject, type PriceNote } from './records.ts'

/** 가진 미국 주식을 합친 수익률 */
export interface Glance {
  percent: number
  at: string
  /** 적을 때 가지고 있던 주식. 지금과 다르면 맞지 않는 값이다. */
  holdings: string
}

export interface Looks {
  /** 공책의 번호. 아직 없으면 빈 글 */
  owner: string
  /** 종목마다 확인한 지금 가격 */
  prices: Record<string, PriceNote>
  glance: Glance | null
}

export const noLooks: Looks = { owner: '', prices: {}, glance: null }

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
  if (!isObject(value)) return null
  const { percent, at, holdings } = value
  if (typeof percent !== 'number' || typeof at !== 'string' || typeof holdings !== 'string') {
    return null
  }
  return { percent, at, holdings }
}

export function parseLooks(text: string | null): Looks | null {
  try {
    const value: unknown = JSON.parse(text ?? 'null')
    if (!isObject(value) || typeof value.owner !== 'string') return null
    const { owner, prices, glance } = value
    return { owner, prices: readPrices(prices), glance: readGlance(glance) }
  } catch {
    return null
  }
}

/** 가진 주식을 한 줄로. 사거나 팔거나 고치면 달라진다. */
export function printOf(holdings: Holding[]): string {
  return holdings
    .map(({ symbol, quantity, cost }) => `${symbol} ${String(quantity)} ${String(cost)}`)
    .toSorted()
    .join()
}

const stored = createStored<Looks>({
  key: 'notebook-stocks-looks',
  parse: parseLooks,
  create: () => noLooks,
  initial: noLooks,
})

/** `owner` 공책에서 적은 것만 준다. */
export function useLooks(owner: string): Looks {
  const looks = stored.useStored()
  return looks.owner === owner ? looks : noLooks
}

function change(owner: string, edit: (looks: Looks) => Looks): void {
  stored.update((looks) => edit(looks.owner === owner ? looks : { ...noLooks, owner }))
}

export function notePrice(owner: string, symbol: string, note: PriceNote): void {
  change(owner, (looks) => ({ ...looks, prices: { ...looks.prices, [symbol]: note } }))
}

export function noteGlance(owner: string, glance: Glance): void {
  change(owner, (looks) => ({ ...looks, glance }))
}

/** 거래가 바뀌면 적어 둔 수익률을 비운다. */
export function forgetGlance(): void {
  if (stored.read().glance) stored.update((looks) => ({ ...looks, glance: null }))
}

export function forgetLooks(): void {
  stored.update(() => noLooks)
}
