import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Action } from '../app/notebook/actions.ts'
import { readCheckBooks } from '../app/notebook/check.ts'
import { readCode } from '../app/notebook/code.ts'
import { readRanks } from '../app/notebook/ranking.ts'
import { createNotebook, type Notebook } from '../app/notebook/records.ts'
import { createApi } from './api.ts'
import { dynamoStore } from './dynamo.ts'
import { memoryStore, type Store } from './store.ts'

interface Reply {
  notebook: Notebook
  isImported: boolean
  excluded: number[]
  isOwner: boolean
  code: string
  problem?: string
}

const samsung = 'KRX:005930'
const START = Date.parse('2027-01-04T10:00:07+09:00')

const readRate = () => Promise.resolve(1300)

function setUp(store: Store = memoryStore(), ownerId?: string) {
  const clock = { now: START }
  const api = createApi({ store, readRate, now: () => clock.now, ownerId })
  const call = async (method: string, code: string, body?: unknown) => {
    const response = await api.notebook(
      new Request('http://localhost/api/notebook', {
        method,
        headers: { Authorization: `Bearer ${code}` },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      }),
    )
    // eslint-disable-next-line typescript/no-unsafe-type-assertion -- 테스트가 모양을 확인한다
    const reply = (await response.json()) as Reply
    return { status: response.status, ...reply }
  }
  return {
    clock,
    call,
    act: (code: string, action: Action) => call('PATCH', code, action),
    check: async (code: string, body?: unknown) => {
      const response = await api.check(
        new Request('http://localhost/api/check', {
          method: body === undefined ? 'GET' : 'PATCH',
          headers: { Authorization: `Bearer ${code}` },
          ...(body !== undefined && { body: JSON.stringify(body) }),
        }),
      )
      return { status: response.status, books: readCheckBooks(await response.json()) }
    },
    ranks: async () => readRanks(await (await api.ranking()).json()),
  }
}

function trade(side: 'buy' | 'sell', price: number, quantity = 10) {
  const draft = { symbol: samsung, side, price, rate: 1, quantity, reason: '', memo: '' }
  return { type: 'write', draft } satisfies Action
}

void test('이름이 같아도 번호가 다르고, 열쇠가 맞아야 열린다', async () => {
  const { call } = setUp()
  const first = await call('POST', '', { name: '민지' })
  const second = await call('POST', '', { name: '민지' })
  const a = readCode(first.code)
  const b = readCode(second.code)
  assert.ok(a && b)
  assert.notEqual(a.id, b.id)
  assert.equal((await call('GET', first.code.toLowerCase())).notebook.name, '민지')
  assert.equal((await call('GET', `${a.id}${b.key}`)).status, 401)
  assert.equal((await call('GET', '')).status, 401)
})

void test('이미 쓰는 번호는 주지 않는다', async () => {
  const store = memoryStore()
  let tries = 0
  const { call } = setUp({
    ...store,
    put: (key, item) => {
      tries += 1
      return tries < 3 ? Promise.resolve(false) : store.put(key, item)
    },
  })
  assert.equal((await call('POST', '', {})).status, 200)
  assert.equal(tries, 3)
})

void test('시각은 서버가 초까지 적고, 보낸 시각은 무시한다', async () => {
  const { call } = setUp()
  const { code } = await call('POST', '', {})
  const { draft } = trade('buy', 70_000)
  const body = { type: 'write', draft: { ...draft, at: '2020-01-01T00:00:00' } }
  const { notebook } = await call('PATCH', code, body)
  assert.equal(notebook.records[0]?.at, '2027-01-04T10:00:07')
})

void test('서버도 5분이 지난 기록을 고치거나 지우지 않는다', async () => {
  const { call, act, clock } = setUp()
  const { code } = await call('POST', '', {})
  await act(code, trade('buy', 70_000))
  const { draft } = trade('buy', 60_000)
  clock.now += 5 * 60_000
  assert.equal((await act(code, { type: 'change', id: 1, draft })).status, 200)
  clock.now += 1000
  assert.equal((await act(code, { type: 'change', id: 1, draft })).status, 409)
  assert.equal((await act(code, { type: 'erase', id: 1 })).status, 409)
  const noted = await act(code, { type: 'memo', id: 1, reason: '뉴스를 보고', memo: '' })
  assert.equal(noted.notebook.records[0]?.reason, '뉴스를 보고')
})

void test('돈이 모자라거나, 환율을 속이거나, 모양이 틀리면 적지 않는다', async () => {
  const { call, act } = setUp()
  const { code } = await call('POST', '', {})
  assert.equal((await act(code, trade('buy', 70_000, 1000))).status, 409)
  const { draft } = trade('buy', 100, 1)
  const apple = { ...draft, symbol: 'NASDAQ:AAPL' }
  assert.equal((await act(code, { type: 'write', draft: { ...apple, rate: 1 } })).status, 409)
  assert.equal((await act(code, { type: 'write', draft: { ...apple, rate: 1301 } })).status, 200)
  assert.equal((await call('PATCH', code, { type: 'write', draft: null })).status, 409)
  assert.equal((await call('PATCH', code, null)).status, 409)
})

void test('이익이 큰 다섯 명만 순위에 보이고, 되돌리면 빠진다', async () => {
  const { call, act, ranks } = setUp()
  const codes: string[] = []
  for (const gain of [1, 6, 3, 2, 5, 4, -1]) {
    const { code } = await call('POST', '', { name: `${String(gain)}번` })
    codes.push(code)
    await act(code, trade('buy', 10_000))
    await act(code, trade('sell', 10_000 + gain * 1000))
  }
  const names = async () => (await ranks()).map(({ name }) => name)
  assert.deepEqual(await names(), ['6번', '5번', '4번', '3번', '2번'])
  assert.equal((await ranks())[0]?.profit, 60_000)
  const { notebook } = await act(codes[1] ?? '', { type: 'reset' })
  assert.deepEqual([notebook.name, notebook.records.length], ['6번', 0])
  assert.deepEqual(await names(), ['5번', '4번', '3번', '2번', '1번'])
})

void test('운영자만 거래를 순위에서 빼고 다시 넣는다', async () => {
  const store = memoryStore()
  const { code: owner } = await setUp(store).call('POST', '', { name: '운영자' })
  const { call, act, check, ranks } = setUp(store, readCode(owner)?.id)
  const { code } = await call('POST', '', { name: '뻥튀기' })
  const id = readCode(code)?.id
  await act(code, trade('buy', 10_000))
  await act(code, trade('sell', 90_000))
  const before = await call('GET', code)
  assert.deepEqual([(await call('GET', owner)).isOwner, before.isOwner], [true, false])

  const exclusion = { id, record: 2, isExcluded: true }
  assert.equal((await check(code)).status, 403)
  assert.equal((await check('')).status, 403)
  assert.equal((await check(code, exclusion)).status, 403)
  assert.equal((await setUp(store).check(owner)).status, 403)
  assert.equal((await ranks()).length, 1)

  const { books } = await check(owner)
  assert.deepEqual(books[0]?.rows[0]?.doubts, ['하루 안에 800% 올랐어요'])
  assert.equal((await check(owner, { ...exclusion, record: 9 })).status, 409)
  assert.equal((await check(owner, { id })).status, 400)

  // 순위에서만 빠지고, 다시 넣을 수 있도록 목록에는 남는다.
  const after = await check(owner, exclusion)
  assert.deepEqual([after.books[0]?.profit, after.books[0]?.rows[0]?.isExcluded], [0, true])
  assert.deepEqual(await ranks(), [])
  const mine = await act(code, { type: 'rename', name: '새 이름' })
  assert.deepEqual(mine.excluded, [2])
  assert.deepEqual(mine.notebook.records, before.notebook.records)
  await check(owner, { ...exclusion, isExcluded: false })
  assert.deepEqual(await ranks(), [{ id, name: '새 이름', profit: 800_000 }])
})

void test('뺀 거래를 지우고 새로 적으면 새 거래는 빠지지 않는다', async () => {
  const store = memoryStore()
  const { code: owner } = await setUp(store).call('POST', '', {})
  const { call, act, check, ranks } = setUp(store, readCode(owner)?.id)
  const { code } = await call('POST', '', {})
  await act(code, trade('buy', 10_000))
  await act(code, trade('sell', 90_000))
  await check(owner, { id: readCode(code)?.id, record: 2, isExcluded: true })
  assert.deepEqual((await act(code, { type: 'erase', id: 2 })).excluded, [])
  await act(code, trade('sell', 11_000))
  assert.equal((await ranks())[0]?.profit, 10_000)
})

void test('비슷한 시각에 다른 사람과 가격이 크게 다르면 알려 준다', async () => {
  const store = memoryStore()
  const { code: owner } = await setUp(store).call('POST', '', {})
  const { call, act, check, clock } = setUp(store, readCode(owner)?.id)
  const play = async (price: number) => {
    const { code } = await call('POST', '', { name: String(price) })
    clock.now = START
    await act(code, trade('buy', price))
    clock.now = START + 30 * 60_000
    await act(code, trade('sell', 10_500))
  }
  const doubtsOf = async (name: string) =>
    (await check(owner)).books.find((book) => book.name === name)?.rows.map(({ doubts }) => doubts)
  await play(10_000)
  await play(10_100)
  assert.deepEqual(await doubtsOf('10000'), [[], []])
  await play(9000)
  assert.deepEqual(await doubtsOf('9000'), [
    ['비슷한 시각에 다른 사람이 적은 가격과 11% 달라요'],
    [],
  ])
})

void test('브라우저에만 있던 기록은 옮기되, 되돌리기 전에는 순위에서 뺀다', async () => {
  const { call, act, ranks } = setUp()
  const record = { ...trade('buy', 10_000).draft, id: 1, at: '2026-12-30T10:00' }
  const sold = { ...record, id: 2, side: 'sell', price: 90_000, at: '2026-12-30T10:01' }
  const old = { ...createNotebook(), name: '옛날', records: [record, sold] }
  const { code, isImported, notebook } = await call('POST', '', { notebook: old })
  assert.deepEqual([isImported, notebook.records.length], [true, 2])
  await act(code, { type: 'rename', name: '새 이름' })
  assert.deepEqual(await ranks(), [])
  assert.equal((await act(code, { type: 'reset' })).isImported, false)
  assert.equal((await call('POST', '', { notebook: { ...old, start: 1 } })).status, 400)
})

void test('동시에 적어도 하나도 잃지 않는다', async () => {
  const { call, act } = setUp()
  const { code } = await call('POST', '', {})
  await Promise.all([act(code, trade('buy', 1000)), act(code, trade('buy', 2000))])
  assert.equal((await call('GET', code)).notebook.records.length, 2)
})

void test(
  'DynamoDB에서도 똑같이 동작한다',
  { skip: !process.env.DYNAMODB_ENDPOINT && 'DYNAMODB_ENDPOINT가 있을 때만' },
  async () => {
    const { call, act, ranks } = setUp(dynamoStore())
    const { code } = await call('POST', '', { name: '다이나모' })
    await Promise.all([act(code, trade('buy', 1000)), act(code, trade('buy', 2000))])
    await act(code, trade('sell', 3000, 20))
    assert.equal((await call('GET', code)).notebook.records.length, 3)
    assert.ok((await ranks()).some(({ name }) => name === '다이나모'))
    await act(code, { type: 'reset' })
    assert.ok(!(await ranks()).some(({ name }) => name === '다이나모'))
  },
)
