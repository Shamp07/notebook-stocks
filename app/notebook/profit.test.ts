import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  gainOf,
  gainOfSelling,
  isStale,
  percentFormula,
  readBrought,
  standingOf,
  wonFormula,
} from './profit.ts'
import { type Glance, noLooks, parseLooks, printOf } from './looks.ts'
import { addRecord, createNotebook, type Draft, type Holding, readLedger } from './records.ts'

const apple = 'NASDAQ:AAPL'
const cola = 'NYSE:KO'

function hold(...drafts: Partial<Draft>[]): Holding[] {
  let notebook = createNotebook()
  for (const [index, draft] of drafts.entries()) {
    const next = addRecord(notebook, {
      symbol: apple,
      side: 'buy',
      at: `2027-01-04T10:00:${String(10 + index)}`,
      price: 200,
      rate: 1300,
      quantity: 1,
      reason: '',
      memo: '',
      ...draft,
    })
    assert.ok(next)
    notebook = next
  }
  return readLedger(notebook).holdings
}

/** TradingView가 하는 것처럼 종목 자리에 가격을 넣어 계산한다. */
function draw(formula: string, prices: Record<string, number>): number {
  const [sum = '', paid = ''] = formula.split('-')
  return sum.split('+').reduce((total, part) => {
    const [symbol = '', times = ''] = part.split('*')
    assert.match(times, /^\d+(?:\.\d+)?$/)
    return total + (prices[symbol] ?? NaN) * Number(times)
  }, -Number(paid))
}

const near = (actual: number, expected: number) => {
  assert.ok(Math.abs(actual - expected) < 1e-6, `${String(actual)} != ${String(expected)}`)
}

void test('계산식은 지금 팔 때의 수익률과 같다', () => {
  const [holding] = hold({ quantity: 3 })
  assert.ok(holding)
  near(draw(percentFormula([holding], 1300), { [apple]: 200 }), 0)
  near(draw(percentFormula([holding], 1300), { [apple]: 210 }), 5)
  // 환율이 오른 만큼도 들어간다.
  near(draw(percentFormula([holding], 1430), { [apple]: 200 }), 10)
  near(
    draw(percentFormula([holding], 1391), { [apple]: 180 }),
    gainOf(holding, 180, 1391).ratio * 100,
  )
})

void test('여러 종목을 합친 계산식은 산 돈의 크기대로 섞는다', () => {
  const holdings = hold({ quantity: 3 }, { symbol: cola, price: 50, quantity: 4 })
  const formula = percentFormula(holdings, 1300)
  assert.match(formula, /^NASDAQ:AAPL\*[\d.]+\+NYSE:KO\*[\d.]+-100$/)
  // 60만 원어치는 10% 오르고 20만 원어치는 10% 내렸다.
  near(draw(formula, { [apple]: 220, [cola]: 45 }), 5)
})

void test('아주 비싼 주식을 조금만 사도 지수로 줄여 쓰지 않는다', () => {
  const holdings = hold({ price: 750_000, quantity: 0.000002 }, { symbol: cola, quantity: 30 })
  const formula = percentFormula(holdings, 1300)
  assert.doesNotMatch(formula, /e/)
  near(draw(formula, { [apple]: 750_000, [cola]: 200 }), 0)
})

void test('번 돈은 만 원 단위로 계산한다', () => {
  // 60만 원어치와 26만 원어치
  const holdings = hold(
    { rate: 1000, quantity: 3 },
    { symbol: cola, rate: 1000, price: 65, quantity: 4 },
  )
  near(draw(wonFormula(holdings, 1000), { [apple]: 200, [cola]: 65 }), 0)
  near(draw(wonFormula(holdings, 1000), { [apple]: 210, [cola]: 60 }), 1)
  near(draw(wonFormula(holdings, 1100), { [apple]: 200, [cola]: 65 }), 8.6)
})

void test('팔기 전에 먼저 산 것부터 팔아 얼마를 버는지 안다', () => {
  let notebook = createNotebook()
  const draft = { symbol: apple, side: 'buy', rate: 1000, reason: '', memo: '' } as const
  for (const [at, price] of [
    ['2027-01-04T10:00:00', 100],
    ['2027-01-04T11:00:00', 200],
  ] as const) {
    notebook = addRecord(notebook, { ...draft, at, price, quantity: 2 }) ?? notebook
  }
  const sell = { ...draft, side: 'sell', at: '2027-01-05T10:00:00', price: 210 } as const
  // 100달러짜리 둘과 200달러짜리 하나
  assert.deepEqual(gainOfSelling(notebook, { ...sell, quantity: 3 }), {
    profit: 230_000,
    ratio: 230_000 / 400_000,
  })
  assert.equal(gainOfSelling(notebook, { ...sell, quantity: 5 }), null)

  const [samsung] = hold({ symbol: 'KRX:005930', price: 50_000, rate: 1, quantity: 10 })
  assert.ok(samsung)
  assert.equal(samsung.average, 50_000)
  assert.deepEqual(gainOf(samsung, 45_000, 1), { profit: -50_000, ratio: -0.1 })
})

void test('가져온 가격은 5분 동안만 쓴다', () => {
  const state = { price: 210, checkedAt: 1000 }
  assert.equal(readBrought(state, 1000 + 299_999), 210)
  assert.equal(readBrought(state, 1000 + 300_000), null)
  assert.equal(readBrought(null, 0), null)
  assert.equal(readBrought({ price: '210', checkedAt: 0 }, 0), null)
})

void test('적은 수익률로 산 돈보다 얼마나 늘었는지 계산한다', () => {
  const samsung = 'KRX:005930'
  const holdings = hold({ quantity: 3 }, { symbol: samsung, price: 50_000, rate: 1, quantity: 10 })
  const standing = (glance: Glance | null, prices = {}, own = holdings) =>
    standingOf(own, [], { ...noLooks, glance, prices }, 1300)
  assert.equal(standing(null).basis, 'unknown')
  assert.equal(standing(null, {}, holdings.slice(1)).basis, 'none')

  const glance = { percent: -1.43, at: '2027-01-04T11:00:00', holdings: printOf(holdings) }
  const seen = standing(glance)
  // 78만 원어치 미국 주식만 1.43% 줄고, 국내 주식은 산 그대로
  assert.deepEqual([seen.basis, seen.value - seen.cost], ['glance', -11_154])
  const at = '2027-01-04T11:00:00'
  const both = standing(glance, { [samsung]: { price: 51_000, at } })
  assert.equal(both.value - both.cost, -1154)
})

void test('사거나 팔거나 고치면 적은 수익률은 적지 않은 것이 된다', () => {
  const samsung = { symbol: 'KRX:005930', price: 50_000, rate: 1 }
  const before = hold({ quantity: 3 }, { ...samsung, quantity: 10 })
  const glance = { percent: 1, at: '2027-01-04T11:00:00', holdings: printOf(before) }
  const basis = (own: Holding[]) => standingOf(own, [], { ...noLooks, glance }, 1300).basis
  assert.equal(basis(before), 'glance')
  assert.equal(basis(hold({ quantity: 4 }, { ...samsung, quantity: 10 })), 'unknown')
  assert.equal(basis(hold({ quantity: 3, price: 201 }, { ...samsung, quantity: 10 })), 'unknown')
  // 국내 주식만 바뀌어도 비운다.
  assert.equal(basis(hold({ quantity: 3 }, { ...samsung, quantity: 9 })), 'unknown')
})

void test('망가진 저장 값은 버리고, 읽을 수 있는 것만 읽는다', () => {
  assert.equal(parseLooks('{'), null)
  assert.equal(parseLooks('{"prices":{}}'), null)
  assert.deepEqual(parseLooks('{"owner":"A","prices":{"X":{"price":1}},"glance":{"percent":1}}'), {
    owner: 'A',
    prices: {},
    glance: null,
  })
})

void test('적은 수익률은 15분이 지나면 갱신할 때가 된다', () => {
  assert.equal(isStale('2027-01-04T11:00:00', '2027-01-04T11:14:59'), false)
  assert.equal(isStale('2027-01-04T11:00:00', '2027-01-04T11:15:00'), true)
})
