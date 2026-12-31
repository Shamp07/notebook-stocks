import assert from 'node:assert/strict'
import { test } from 'node:test'

import { canPass, type Guide, parseGuide, stepOf, stepsFor } from './guide.ts'

const on: Guide = { status: 'on', count: 0 }
const place = {
  guide: on,
  pathname: '/market',
  count: 0,
  slipStep: 'chart',
  lookStep: 'gain',
  hasChart: true,
} as const

void test('처음 온 사람에게만 따라 해 볼지 묻는다', () => {
  const guide: Guide = { status: 'new', count: 0 }
  assert.equal(stepOf({ ...place, guide }), 'offer')
  assert.equal(stepOf({ ...place, guide, count: 3 }), null)
  assert.equal(stepOf({ ...place, guide, pathname: '/settings' }), null)
  assert.equal(stepOf({ ...place, guide: { status: 'off', count: 0 } }), null)
})

void test('종목을 고르고, 거래를 적고, 내 주식과 코드까지 간다', () => {
  const pathname = '/stocks/NASDAQ-AAPL'
  assert.equal(stepOf(place), 'stock')
  assert.equal(stepOf({ ...place, pathname }), 'chart')
  assert.equal(stepOf({ ...place, pathname, slipStep: 'reason' }), 'reason')
  assert.equal(stepOf({ ...place, pathname, count: 1 }), 'written')
  const look = { ...place, pathname: '/portfolio', count: 1 }
  assert.equal(stepOf(look), 'gain')
  assert.equal(stepOf({ ...look, lookStep: 'since' }), 'since')
  assert.equal(stepOf({ ...look, lookStep: 'holding' }), 'holding')
  assert.equal(stepOf({ ...place, pathname: '/settings', count: 1 }), 'code')
})

void test('국내 주식만 가졌으면 수익률 그래프의 차례를 건너뛴다', () => {
  const look = { ...place, pathname: '/portfolio', count: 1, hasChart: false }
  assert.equal(stepOf(look), 'holding')
  assert.deepEqual([stepsFor(true).length, stepsFor(false).length], [10, 8])
  assert.equal(stepsFor(false).includes('since'), false)
})

void test('이미 거래가 있는 사람이 다시 보면 새로 적을 때까지 기다리고, 넘어갈 수도 있다', () => {
  assert.equal(stepOf({ ...place, guide: { status: 'on', count: 5 }, count: 5 }), 'stock')
  assert.equal(stepOf({ ...place, guide: { status: 'on', count: 5 }, count: 6 }), 'written')
  assert.equal(stepOf({ ...place, guide: { status: 'on', count: -1 } }), 'written')
})

void test('칸을 채워야 다음으로 넘어간다', () => {
  assert.equal(canPass('chart', 'price'), true)
  assert.equal(canPass('price', 'price'), false)
  assert.equal(canPass('price', 'amount'), true)
  assert.equal(canPass('reason', 'reason'), false)
  assert.equal(canPass('reason', 'write'), true)
})

void test('망가진 저장 값은 버린다', () => {
  assert.deepEqual(parseGuide('{"status":"on","count":2}'), { status: 'on', count: 2 })
  for (const text of [null, '{', 'null', '{"status":"?","count":1}', '{"status":"on"}'])
    assert.equal(parseGuide(text), null)
})
