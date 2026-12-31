import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createDayRate, type Rate } from './rate.ts'
import { memoryStore } from './store.ts'

const HOUR = 60 * 60 * 1000

void test('환율은 하루에 하나로 정하고 한국 시각 자정에 바뀐다', async () => {
  const store = memoryStore()
  const clock = { now: Date.parse('2026-12-31T09:00:00+09:00') }
  let published: Rate | null = null
  let count = 0
  const set = () =>
    createDayRate({
      store,
      now: () => clock.now,
      fetchRate: () => {
        count += 1
        return Promise.resolve(published)
      },
    })
  const readRate = set()
  assert.equal(await readRate(), null)

  published = { rate: 1300, date: '2026-12-30' }
  clock.now += HOUR
  assert.equal((await readRate())?.rate, 1300)

  // 낮에 새로 발표돼도, 다른 서버에서도 그날은 그대로다.
  published = { rate: 1400, date: '2026-12-31' }
  clock.now += 13 * HOUR
  assert.equal((await readRate())?.rate, 1300)
  assert.equal((await set()())?.rate, 1300)
  assert.equal(count, 2)

  // 새날에 받지 못하면 전날 것을 쓰다가, 받으면 바꾼다.
  published = null
  clock.now += 2 * HOUR
  assert.equal((await readRate())?.rate, 1300)
  published = { rate: 1400, date: '2026-12-31' }
  clock.now += HOUR
  assert.equal((await readRate())?.rate, 1400)
})

void test('동시에 정해도 모두 같은 환율을 쓴다', async () => {
  const store = memoryStore()
  const read = (rate: number) =>
    createDayRate({
      store,
      now: () => 0,
      fetchRate: () => Promise.resolve({ rate, date: '1970-01-01' }),
    })()
  const [one, two] = await Promise.all([read(1300), read(1301)])
  assert.equal(one?.rate, two?.rate)
})
