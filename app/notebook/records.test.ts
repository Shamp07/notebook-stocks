import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  availableCash,
  availableShares,
  createNotebook,
  type Draft,
  eraseRecord,
  lastPriceOf,
  type Notebook,
  parseNotebook,
  readLedger,
  writeRecord,
} from './records.ts'
import { review } from './stats.ts'
import { symbolFromPath } from './stocks.ts'

const samsung = 'KRX:005930'
const apple = 'NASDAQ:AAPL'

function draft(change: Partial<Draft>): Draft {
  return {
    symbol: samsung,
    side: 'buy',
    at: '2027-01-04T10:00',
    price: 70_000,
    quantity: 10,
    reason: '',
    memo: '',
    ...change,
  }
}

function write(notebook: Notebook, change: Partial<Draft>, id?: number): Notebook {
  const next = writeRecord(notebook, draft(change), id)
  assert.ok(next)
  return next
}

void test('원과 달러 지갑은 따로 계산한다', () => {
  let notebook = write(createNotebook(), {})
  notebook = write(notebook, { symbol: apple, price: 199.99, quantity: 3 })
  assert.deepEqual(readLedger(notebook.records).cash, { KRW: 9_300_000, USD: 9_400.03 })
})

void test('먼저 산 것부터 판 것으로 보고 손익을 나눈다', () => {
  let notebook = write(createNotebook(), { reason: '뉴스를 보고' })
  notebook = write(notebook, { at: '2027-01-05T10:00', price: 80_000, reason: '그냥 느낌으로' })
  notebook = write(notebook, { side: 'sell', at: '2027-01-06T10:00', price: 75_000, quantity: 15 })
  const { closings, holdings } = readLedger(notebook.records)
  assert.deepEqual(
    closings.map(({ quantity, profit }) => [quantity, profit]),
    [
      [10, 50_000],
      [5, -25_000],
    ],
  )
  assert.deepEqual(holdings, [{ symbol: samsung, quantity: 5, cost: 400_000 }])

  const { total, byReason, averageDays } = review(closings)
  assert.equal(total.count, 2)
  assert.equal(total.wins, 1)
  assert.equal(averageDays, 1.5)
  assert.deepEqual(
    byReason.map(({ label }) => label),
    ['뉴스를 보고', '그냥 느낌으로'],
  )
})

void test('돈이나 주식이 모자라면 적지 않는다', () => {
  const notebook = createNotebook()
  assert.equal(writeRecord(notebook, draft({ quantity: 143 })), null)
  assert.equal(writeRecord(notebook, draft({ side: 'sell' })), null)
  assert.equal(writeRecord(notebook, draft({ price: 0 })), null)
  assert.equal(writeRecord(notebook, draft({ quantity: 1.5 })), null)
  assert.equal(writeRecord(notebook, draft({ at: '어제' })), null)
})

void test('지난 시각에 끼워 적으면 뒤의 기록까지 맞아야 한다', () => {
  let notebook = write(createNotebook(), { at: '2027-01-10T10:00', quantity: 100 })
  assert.equal(availableCash(notebook.records, 'KRW', '2027-01-05T10:00'), 3_000_000)
  assert.equal(availableShares(notebook.records, samsung, '2027-01-05T10:00'), 0)
  assert.equal(availableShares(notebook.records, samsung, '2027-01-11T10:00'), 100)
  assert.equal(writeRecord(notebook, draft({ at: '2027-01-05T10:00', quantity: 50 })), null)
  notebook = write(notebook, { at: '2027-01-05T10:00', quantity: 40 })
  assert.equal(notebook.records.length, 2)
})

void test('고치고 지울 때도 뒤의 판 기록과 맞아야 한다', () => {
  let notebook = write(createNotebook(), {})
  notebook = write(notebook, { side: 'sell', at: '2027-01-05T10:00' })
  assert.equal(eraseRecord(notebook, 1), null)
  assert.equal(writeRecord(notebook, draft({ quantity: 5 }), 1), null)
  notebook = write(notebook, { price: 60_000 }, 1)
  assert.equal(readLedger(notebook.records).closings[0]?.profit, 100_000)
  const erased = eraseRecord(notebook, 2)
  assert.equal(erased?.records.length, 1)
})

void test('가장 최근에 적은 가격을 안다', () => {
  let notebook = write(createNotebook(), {})
  assert.equal(lastPriceOf(notebook, samsung)?.price, 70_000)
  notebook = { ...notebook, prices: { [samsung]: { price: 72_000, at: '2027-01-04T11:00' } } }
  assert.equal(lastPriceOf(notebook, samsung)?.price, 72_000)
  assert.equal(lastPriceOf(notebook, apple), null)
})

void test('저장한 공책은 그대로 읽히고, 깨진 기록은 버린다', () => {
  const notebook = write(createNotebook(), { memo: '  메모 ' })
  assert.equal(notebook.records[0]?.memo, '메모')
  assert.deepEqual(parseNotebook(JSON.stringify(notebook)), notebook)
  assert.equal(parseNotebook('{'), null)
  assert.equal(parseNotebook(JSON.stringify({ ...notebook, records: [{ id: 1 }] })), null)
})

void test('주소에서 종목 기호를 읽는다', () => {
  assert.equal(symbolFromPath('KRX-005930'), samsung)
  assert.equal(symbolFromPath('nasdaq-aapl'), apple)
  assert.equal(symbolFromPath('KRX-59'), null)
  assert.equal(symbolFromPath('<script>'), null)
})
