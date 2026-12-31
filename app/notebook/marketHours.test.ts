import assert from 'node:assert/strict'
import { test } from 'node:test'

import { closedSpanOf, marketTimeOf } from './marketHours.ts'

const samsung = 'KRX:005930'
const apple = 'NASDAQ:AAPL'

void test('국내는 한국 시각, 미국은 뉴욕 시각으로 장이 열렸는지 본다', () => {
  // 2027년 1월 4일은 월요일
  assert.deepEqual(marketTimeOf(samsung, '2027-01-04T09:00:00'), { local: null, isOpen: true })
  assert.equal(marketTimeOf(samsung, '2027-01-04T15:30:00').isOpen, false)
  assert.equal(marketTimeOf(samsung, '2027-01-03T10:00').isOpen, false)
  assert.deepEqual(marketTimeOf(apple, '2027-01-04T23:30:00'), {
    local: '2027-01-04T09:30',
    isOpen: true,
  })
  assert.equal(marketTimeOf(apple, '2027-01-04T10:00:00').isOpen, false)
  // 여름에는 한 시간 이르다.
  assert.equal(marketTimeOf(apple, '2027-07-05T22:30:00').isOpen, true)
})

void test('시장이 모두 쉬는 동안은 같은 날짜로 묶는다', () => {
  assert.equal(closedSpanOf(samsung, '2027-01-04T10:00:00'), null)
  assert.equal(closedSpanOf(samsung, '2027-01-04T19:59:00'), null)
  // 월요일 밤과 화요일 새벽
  assert.equal(closedSpanOf(samsung, '2027-01-04T20:00:00'), '2027-01-05')
  assert.equal(closedSpanOf(samsung, '2027-01-05T07:59:00'), '2027-01-05')
  // 금요일 밤부터 월요일 아침까지
  for (const at of ['2027-01-08T21:00:00', '2027-01-09T12:00:00', '2027-01-11T07:00:00']) {
    assert.equal(closedSpanOf(samsung, at), '2027-01-11')
  }
  // 뉴욕의 금요일 20시는 한국의 토요일 10시
  assert.equal(closedSpanOf(apple, '2027-01-09T09:59:00'), null)
  assert.equal(closedSpanOf(apple, '2027-01-09T10:00:00'), '2027-01-10')
  assert.equal(closedSpanOf(apple, '2027-01-11T09:00:00'), '2027-01-10')
  assert.equal(closedSpanOf(apple, '2027-01-11T10:00:00'), null)
})
