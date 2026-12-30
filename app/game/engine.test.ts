import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  createNotebook,
  findStock,
  INITIAL_CASH,
  maxQuantity,
  newsOn,
  parseNotebook,
  placeOrder,
  priceOn,
  pricesUntil,
  readLedger,
  type Stock,
  stocks,
  totalAssets,
} from './engine.ts'

function stockOf(id: string): Stock {
  const stock = findStock(id)
  assert.ok(stock)
  return stock
}

const lunch = stockOf('lunch')
const eraser = stockOf('eraser')

void test('같은 공책의 가격은 어떤 순서로 읽어도 같다', () => {
  const far = pricesUntil(11, lunch, 200)
  assert.deepEqual(pricesUntil(11, lunch, 5), far.slice(0, 65))
  assert.equal(priceOn(11, lunch, 200), far.at(-1))
  assert.notDeepEqual(pricesUntil(12, lunch, 200), far)
})

void test('가격은 오래 지나도 0이 되거나 폭주하지 않고, 하루 30%를 넘지 않는다', () => {
  for (let seed = 1; seed <= 30; seed += 1) {
    for (const stock of stocks) {
      const prices = pricesUntil(seed, stock, 1000)
      prices.forEach((price, index) => {
        const previous = prices[index - 1] ?? price
        assert.ok(price > stock.basePrice / 40 && price < stock.basePrice * 40)
        assert.ok(Math.abs(price / previous - 1) <= 0.31)
      })
    }
  }
})

void test('사고팔면 현금, 평균 단가, 손익이 맞는다', () => {
  let notebook = createNotebook(7)
  const first = priceOn(7, lunch, 1)
  notebook = placeOrder(notebook, lunch, 'buy', 10, '  이유  ')
  assert.equal(notebook.trades[0]?.memo, '이유')
  assert.equal(totalAssets(notebook), INITIAL_CASH)

  notebook = { ...notebook, day: 9 }
  const second = priceOn(7, lunch, 9)
  notebook = placeOrder(notebook, lunch, 'buy', 10, '')
  notebook = placeOrder(notebook, lunch, 'sell', 5, '')

  const { cash, holdings, realized } = readLedger(notebook.trades)
  const average = (first + second) / 2
  assert.equal(cash, INITIAL_CASH - first * 10 - second * 10 + second * 5)
  assert.equal(holdings[0]?.quantity, 15)
  assert.ok(Math.abs((holdings[0]?.cost ?? 0) - average * 15) < 0.01)
  assert.ok(Math.abs((realized.get(3) ?? 0) - (second - average) * 5) < 0.01)
  assert.equal(totalAssets(notebook), INITIAL_CASH + (second - first) * 10)
  assert.equal(totalAssets(notebook, 1), INITIAL_CASH)
})

void test('다 팔면 보유 목록에서 사라지고 다시 살 수 있다', () => {
  let notebook = placeOrder(createNotebook(3), eraser, 'buy', 2, '')
  notebook = placeOrder(notebook, eraser, 'sell', 2, '')
  assert.deepEqual(readLedger(notebook.trades).holdings, [])
  notebook = placeOrder(notebook, eraser, 'buy', 1, '')
  assert.equal(readLedger(notebook.trades).holdings[0]?.cost, priceOn(3, eraser, 1))
})

void test('현금이나 보유 수량을 넘는 주문은 받지 않는다', () => {
  const notebook = createNotebook(5)
  const limit = maxQuantity(notebook, eraser, 'buy')
  assert.equal(placeOrder(notebook, eraser, 'buy', limit + 1, ''), notebook)
  assert.equal(placeOrder(notebook, eraser, 'sell', 1, ''), notebook)
  assert.equal(placeOrder(notebook, eraser, 'buy', 0, ''), notebook)
  assert.equal(placeOrder(notebook, eraser, 'buy', 1.5, ''), notebook)
  assert.ok(readLedger(placeOrder(notebook, eraser, 'buy', limit, '').trades).cash >= 0)
})

void test('소식은 가끔만 나온다', () => {
  let count = 0
  for (let day = 1; day <= 200; day += 1) count += newsOn(1, day).length
  assert.ok(count > 80 && count < 220, String(count))
})

void test('저장한 공책은 그대로 읽히고, 깨진 기록은 버린다', () => {
  const notebook = placeOrder(createNotebook(9), lunch, 'buy', 1, '메모')
  assert.deepEqual(parseNotebook(JSON.stringify(notebook)), notebook)
  assert.equal(parseNotebook(null), null)
  assert.equal(parseNotebook('{'), null)
  assert.equal(parseNotebook('{"version":1}'), null)
  assert.equal(parseNotebook(JSON.stringify({ ...notebook, trades: [{ id: 1 }] })), null)
})
