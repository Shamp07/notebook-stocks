import assert from 'node:assert/strict'
import { afterEach, mock, test } from 'node:test'

import { createHourRate, fetchRate } from './rate.ts'
import { memoryStore } from './store.ts'

const MINUTE = 60 * 1000

afterEach(() => {
  mock.restoreAll()
  delete process.env.OPENEXCHANGERATES_APP_ID
})

void test('환율은 한 시간에 하나로 정하고 정각에 바뀐다', async () => {
  const store = memoryStore()
  const clock = { now: Date.parse('2026-12-31T09:10:00+09:00') }
  let published: number | null = null
  let count = 0
  const set = () =>
    createHourRate({
      store,
      now: () => clock.now,
      fetchRate: () => {
        count += 1
        return Promise.resolve(published)
      },
    })
  const readRate = set()
  assert.deepEqual(await readRate(), { rate: null, before: null, refreshIn: 5 * MINUTE })

  published = 1300
  assert.deepEqual(await readRate(), { rate: 1300, before: null, refreshIn: 50 * MINUTE })

  // 그 사이에 바뀌어도, 다른 서버에서도 그 시간에는 그대로다.
  published = 1400
  clock.now += 49 * MINUTE
  assert.equal((await readRate()).rate, 1300)
  assert.equal((await set()()).rate, 1300)
  assert.equal(count, 2)

  // 다음 시간에 받지 못하면 전 것을 쓰고, 5분 뒤에 다시 해 본다.
  published = null
  clock.now += MINUTE
  assert.deepEqual(await readRate(), { rate: 1300, before: null, refreshIn: 5 * MINUTE })
  published = 1400
  clock.now += MINUTE
  assert.equal((await readRate()).rate, 1300)
  clock.now += 4 * MINUTE
  assert.equal((await readRate()).rate, 1400)
  assert.equal(count, 4)
  assert.deepEqual((await readRate()).before, { rate: 1300, hoursAgo: 1 })

  // 세 시간 동안 아무도 오지 않았으면 세 시간 전과 견준다. 다른 서버도 같은 것을 본다.
  published = 1380
  clock.now += 180 * MINUTE
  assert.deepEqual((await readRate()).before, { rate: 1400, hoursAgo: 3 })
  assert.deepEqual((await set()()).before, { rate: 1400, hoursAgo: 3 })
})

void test('동시에 정해도 모두 같은 환율을 쓴다', async () => {
  const store = memoryStore()
  const read = (rate: number) =>
    createHourRate({ store, now: () => 0, fetchRate: () => Promise.resolve(rate) })()
  const [one, two] = await Promise.all([read(1300), read(1301)])
  assert.equal(one?.rate, two?.rate)
})

void test('다른 곳에서 받은 환율은 섞이지 않는다', async () => {
  const store = memoryStore()
  const read = (rate: number) =>
    createHourRate({ store, now: () => 0, fetchRate: () => Promise.resolve(rate) })()
  assert.equal((await read(1300)).rate, 1300)
  process.env.OPENEXCHANGERATES_APP_ID = 'secret'
  assert.equal((await read(1310)).rate, 1310)
  delete process.env.OPENEXCHANGERATES_APP_ID
  assert.equal((await read(1320)).rate, 1300)
})

void test('App ID가 있으면 한 시간마다 바뀌는 곳에서 받는다', async () => {
  const urls: string[] = []
  let body: unknown = { base: 'USD', rates: { KRW: 1333.456789 } }
  let status = 200
  mock.method(globalThis, 'fetch', (url: string) => {
    urls.push(url)
    return Promise.resolve(Response.json(body, { status }))
  })
  const error = mock.method(console, 'error', () => undefined)
  process.env.OPENEXCHANGERATES_APP_ID = 'secret'
  assert.equal(await fetchRate(), 1333.46)
  assert.match(urls[0] ?? '', /^https:\/\/openexchangerates\.org\/.*app_id=secret/)

  body = { base: 'EUR', rates: { KRW: 1500 } }
  assert.equal(await fetchRate(), null)
  status = 401
  assert.equal(await fetchRate(), null)
  assert.doesNotMatch(JSON.stringify(error.mock.calls.map((call) => call.arguments)), /secret/)

  delete process.env.OPENEXCHANGERATES_APP_ID
  status = 200
  body = { rate: 1333.35 }
  assert.equal(await fetchRate(), 1333.35)
  assert.match(urls.at(-1) ?? '', /frankfurter/)
})
