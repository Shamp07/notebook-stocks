import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  checkPerson,
  type CheckSource,
  doubtsIn,
  looksUntil,
  readPerson,
  summaryOf,
  withVerified,
} from './check.ts'
import { addRecord, createNotebook, type Draft } from './records.ts'

const samsung = 'KRX:005930'

function sourceOf(trades: [Draft['side'], string, number, number][]): CheckSource {
  let notebook = createNotebook()
  for (const [side, at, price, quantity] of trades) {
    const draft = { symbol: samsung, side, at, price, quantity, rate: 1, reason: '', memo: '' }
    const next = addRecord(notebook, draft)
    assert.ok(next)
    notebook = next
  }
  return { id: 'AAAAAA', notebook, excluded: [], verified: [], isMuted: false }
}

void test('판 거래마다 산 거래를 묶고, 수상한 것과 이익이 큰 것부터 준다', () => {
  const source = sourceOf([
    ['buy', '2027-01-04T10:00:00', 1000, 10],
    ['buy', '2027-01-04T11:00:00', 2000, 10],
    ['sell', '2027-01-05T10:00:00', 1200, 5],
    ['sell', '2027-01-06T10:00:00', 1900, 15],
    // 토요일에 사서 일요일에 올려 판다.
    ['buy', '2027-01-09T10:00:00', 1000, 1],
    ['sell', '2027-01-10T10:00:00', 1020, 1],
  ])
  const person = checkPerson(source, [])
  assert.deepEqual(
    person.sales.map(({ id, trades, profit, doubts }) => [
      id,
      trades.map((trade) => trade.id),
      profit,
      doubts.length,
    ]),
    [
      [6, [5, 6], 20, 1],
      [4, [1, 2, 4], 3500, 0],
      [3, [1, 3], 1000, 0],
    ],
  )
  assert.deepEqual(person.sales[0]?.doubts, ['시장이 쉬는 동안 가격이 달라졌어요'])
  assert.deepEqual(
    doubtsIn(person).map(({ owner, id }) => [owner, id]),
    [['AAAAAA', 6]],
  )
  const { left, share } = summaryOf(person)
  assert.deepEqual([left, share], [3, 0])
  assert.deepEqual(readPerson(JSON.parse(JSON.stringify(person))), person)
})

void test('산 거래 하나를 빼면 그 몫만 빠진다', () => {
  const source = sourceOf([
    ['buy', '2027-01-04T10:00:00', 1000, 10],
    ['buy', '2027-01-04T11:00:00', 2000, 10],
    ['sell', '2027-01-06T10:00:00', 2100, 20],
  ])
  const { profit, sales } = checkPerson({ ...source, excluded: [1], verified: [2, 3] }, [])
  assert.deepEqual([profit, sales[0]?.profit, sales[0]?.counted], [1000, 12_000, 1000])
  // 뺀 것을 빼고 나머지를 다 봤으면 본 것이다.
  assert.equal(sales[0]?.state, 'verified')
  assert.equal(checkPerson({ ...source, excluded: [3] }, []).sales[0]?.state, 'excluded')
})

void test('이익이 큰 것부터 보면 몇 건이면 되는지 안다', () => {
  const source = sourceOf([
    ['buy', '2027-01-04T10:00:00', 1000, 100],
    ['sell', '2027-01-05T10:00:00', 1080, 50],
    ['sell', '2027-01-05T10:01:00', 1080, 10],
    ['sell', '2027-01-05T10:02:00', 1010, 20],
    ['sell', '2027-01-05T10:03:00', 900, 20],
  ])
  const person = checkPerson(source, [])
  // 4,000원, 800원, 200원을 벌고 2,000원을 잃었다. 손해 본 것은 보지 않아도 된다.
  assert.deepEqual([looksUntil(person.sales, 0.8), looksUntil(person.sales, 0.9)], [1, 2])
  assert.equal(looksUntil(person.sales, 1), 3)

  const seen = withVerified(person, [1, 2])
  assert.deepEqual(seen, checkPerson({ ...source, verified: [1, 2] }, []))
  assert.equal(looksUntil(seen.sales, 0.8), 0)
})
