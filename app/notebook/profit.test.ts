import assert from 'node:assert/strict'
import { test } from 'node:test'

import { gainOf, profitFormula, readBrought } from './profit.ts'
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
  const parts = formula.replace(/-100$/, '').split('+')
  const sum = parts.reduce((total, part) => {
    const [symbol = '', times = ''] = part.split('*')
    assert.match(times, /^\d+(?:\.\d+)?$/)
    return total + (prices[symbol] ?? NaN) * Number(times)
  }, 0)
  return sum - 100
}

const near = (actual: number, expected: number) => {
  assert.ok(Math.abs(actual - expected) < 1e-6, `${String(actual)} != ${String(expected)}`)
}

void test('계산식은 지금 팔 때의 수익률과 같다', () => {
  const [holding] = hold({ quantity: 3 })
  assert.ok(holding)
  near(draw(profitFormula([holding], 1300), { [apple]: 200 }), 0)
  near(draw(profitFormula([holding], 1300), { [apple]: 210 }), 5)
  // 환율이 오른 만큼도 들어간다.
  near(draw(profitFormula([holding], 1430), { [apple]: 200 }), 10)
  near(
    draw(profitFormula([holding], 1391), { [apple]: 180 }),
    gainOf(holding, 180, 1391).ratio * 100,
  )
})

void test('여러 종목을 합친 계산식은 산 돈의 크기대로 섞는다', () => {
  const holdings = hold({ quantity: 3 }, { symbol: cola, price: 50, quantity: 4 })
  const formula = profitFormula(holdings, 1300)
  assert.match(formula, /^NASDAQ:AAPL\*[\d.]+\+NYSE:KO\*[\d.]+-100$/)
  // 60만 원어치는 10% 오르고 20만 원어치는 10% 내렸다.
  near(draw(formula, { [apple]: 220, [cola]: 45 }), 5)
})

void test('아주 비싼 주식을 조금만 사도 지수로 줄여 쓰지 않는다', () => {
  const holdings = hold({ price: 750_000, quantity: 0.000002 }, { symbol: cola, quantity: 30 })
  const formula = profitFormula(holdings, 1300)
  assert.doesNotMatch(formula, /e/)
  near(draw(formula, { [apple]: 750_000, [cola]: 200 }), 0)
})

void test('번 돈을 주가와 환율로 나누어 본다', () => {
  // 200달러와 220달러에 샀으니 평균 210달러
  const [holding] = hold({ rate: 1300 }, { price: 220, rate: 1300 })
  assert.ok(holding)
  assert.equal(holding.average, 210)
  const gain = gainOf(holding, 231, 1365)
  assert.equal(gain.profit, 231 * 2 * 1365 - 546_000)
  near(gain.byPrice, 0.1)
  near(gain.byRate, 0.05)
  near((1 + gain.byPrice) * (1 + gain.byRate) - 1, gain.ratio)

  const [samsung] = hold({ symbol: 'KRX:005930', price: 50_000, rate: 1, quantity: 10 })
  assert.ok(samsung)
  assert.deepEqual(gainOf(samsung, 45_000, 1), {
    profit: -50_000,
    ratio: -0.1,
    byPrice: 45_000 / 50_000 - 1,
    byRate: 0,
  })
})

void test('가져온 가격은 5분 동안만 쓴다', () => {
  const state = { price: 210, checkedAt: 1000 }
  assert.equal(readBrought(state, 1000 + 299_999), 210)
  assert.equal(readBrought(state, 1000 + 300_000), null)
  assert.equal(readBrought(null, 0), null)
  assert.equal(readBrought({ price: '210', checkedAt: 0 }, 0), null)
})
