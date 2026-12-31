import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  addRecord,
  availableCash,
  availableShares,
  changeMemo,
  changeRecord,
  createNotebook,
  type Draft,
  eraseRecord,
  floorShares,
  lastPriceOf,
  type Notebook,
  parseNotebook,
  readLedger,
  wonOf,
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
    rate: 1,
    quantity: 10,
    reason: '',
    memo: '',
    ...change,
  }
}

const soon = '2027-01-04T10:05'

function write(notebook: Notebook, change: Partial<Draft>): Notebook {
  const next = addRecord(notebook, draft(change))
  assert.ok(next)
  return next
}

void test('미국 주식은 그날 환율로 원 지갑에서 낸다', () => {
  let notebook = write(createNotebook(), {})
  notebook = write(notebook, { symbol: apple, price: 200, rate: 1300, quantity: 0.5 })
  assert.equal(readLedger(notebook).cash, 9_170_000)
  notebook = write(notebook, {
    symbol: apple,
    side: 'sell',
    at: '2027-01-05T10:00',
    price: 200,
    rate: 1400,
    quantity: 0.5,
  })
  assert.equal(readLedger(notebook).closings[0]?.profit, 10_000)
})

void test('원으로 적은 금액은 살 수 있는 주식 수로 바뀐다', () => {
  assert.equal(floorShares(100_000 / 70_000, samsung), 1)
  assert.equal(floorShares(50_000 / 70_000, samsung), 0)
  const quantity = floorShares(100_000 / (343.41 * 1334.37), apple)
  assert.equal(wonOf({ price: 343.41, rate: 1334.37, quantity }), 100_000)
})

void test('소수점 주식을 나눠 팔아도 금액과 수량이 남거나 모자라지 않는다', () => {
  const us = { symbol: apple, price: 343.41, rate: 1334.37 }
  let notebook = write(createNotebook(), { ...us, quantity: 0.1 })
  notebook = write(notebook, { ...us, quantity: 0.2 })
  notebook = write(notebook, { ...us, side: 'sell', at: '2027-01-05T10:00', quantity: 0.15 })
  notebook = write(notebook, { ...us, side: 'sell', at: '2027-01-06T10:00', quantity: 0.15 })
  const { cash, holdings, closings } = readLedger(notebook)
  assert.deepEqual(holdings, [])
  assert.equal(
    closings.reduce((sum, { profit }) => sum + profit, 0),
    cash - notebook.start,
  )
})

void test('달러 지갑이 있던 첫 버전의 공책을 원으로 옮긴다', () => {
  const record = { id: 1, symbol: apple, side: 'buy', at: '2026-12-30T12:50', reason: '', memo: '' }
  const old = { version: 1, name: '민지', added: [] }
  const full = { ...old, records: [{ ...record, price: 100, quantity: 100 }] }
  const moved = parseNotebook(JSON.stringify(full))
  assert.equal(moved?.start, 23_343_701)
  assert.equal(readLedger(moved).isValid, true)
  assert.equal(parseNotebook(JSON.stringify({ ...old, records: [] }))?.start, 10_000_000)
})

void test('먼저 산 것부터 판 것으로 보고 손익을 나눈다', () => {
  let notebook = write(createNotebook(), { reason: '뉴스를 보고' })
  notebook = write(notebook, { at: '2027-01-05T10:00', price: 80_000, reason: '그냥 느낌으로' })
  notebook = write(notebook, { side: 'sell', at: '2027-01-06T10:00', price: 75_000, quantity: 15 })
  const { closings, holdings } = readLedger(notebook)
  assert.deepEqual(
    closings.map(({ quantity, profit }) => [quantity, profit]),
    [
      [10, 50_000],
      [5, -25_000],
    ],
  )
  // 먼저 산 7만 원짜리는 모두 팔려 8만 원짜리만 남았다.
  assert.deepEqual(holdings, [
    { symbol: samsung, quantity: 5, cost: 400_000, rate: 1, average: 80_000 },
  ])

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
  assert.equal(addRecord(notebook, draft({ quantity: 143 })), null)
  assert.equal(addRecord(notebook, draft({ side: 'sell' })), null)
  assert.equal(addRecord(notebook, draft({ price: 0 })), null)
  assert.equal(addRecord(notebook, draft({ quantity: 1.5 })), null)
  assert.equal(addRecord(notebook, draft({ at: '어제' })), null)
})

void test('지난 시각에 끼워 적으면 뒤의 기록까지 맞아야 한다', () => {
  let notebook = write(createNotebook(), { at: '2027-01-10T10:00', quantity: 100 })
  assert.equal(availableCash(notebook, '2027-01-05T10:00'), 3_000_000)
  assert.equal(availableShares(notebook.records, samsung, '2027-01-05T10:00'), 0)
  assert.equal(availableShares(notebook.records, samsung, '2027-01-11T10:00'), 100)
  assert.equal(addRecord(notebook, draft({ at: '2027-01-05T10:00', quantity: 50 })), null)
  notebook = write(notebook, { at: '2027-01-05T10:00', quantity: 40 })
  assert.equal(notebook.records.length, 2)
})

void test('고치고 지울 때도 뒤의 판 기록과 맞아야 한다', () => {
  let notebook = write(createNotebook(), {})
  notebook = write(notebook, { side: 'sell', at: soon })
  assert.equal(eraseRecord(notebook, 1, soon), null)
  assert.equal(changeRecord(notebook, 1, draft({ quantity: 5 }), soon), null)
  const changed = changeRecord(notebook, 1, draft({ price: 60_000 }), soon)
  assert.ok(changed)
  assert.equal(readLedger(changed).closings[0]?.profit, 100_000)
  assert.equal(eraseRecord(changed, 2, soon)?.records.length, 1)
})

void test('5분이 지나면 이유만 고칠 수 있고, 시각은 언제나 그대로다', () => {
  const late = '2027-01-04T10:05:01'
  const notebook = write(createNotebook(), {})
  const moved = changeRecord(notebook, 1, draft({ at: '2027-01-01T09:00' }), soon)
  assert.equal(moved?.records[0]?.at, '2027-01-04T10:00')
  assert.equal(changeRecord(notebook, 1, draft({ price: 60_000 }), late), null)
  assert.equal(eraseRecord(notebook, 1, late), null)
  const noted = changeMemo(notebook, 1, { reason: '뉴스를 보고', memo: ' 후회 ' })
  assert.deepEqual(noted.records[0], {
    ...notebook.records[0],
    reason: '뉴스를 보고',
    memo: '후회',
  })
})

void test('가장 최근에 적은 가격을 안다', () => {
  let notebook = write(createNotebook(), {})
  const { records } = notebook
  assert.equal(lastPriceOf(records, samsung, undefined)?.price, 70_000)
  const later = { price: 72_000, at: '2027-01-04T11:00' }
  assert.equal(lastPriceOf(records, samsung, later)?.price, 72_000)
  // 확인한 뒤에 거래를 적었으면 거래한 가격이 더 새것이다.
  const earlier = { price: 72_000, at: '2027-01-03T11:00' }
  assert.equal(lastPriceOf(records, samsung, earlier)?.price, 70_000)
  assert.equal(lastPriceOf(records, apple, undefined), null)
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
