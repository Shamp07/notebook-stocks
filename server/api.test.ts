import assert from 'node:assert/strict'
import { test } from 'node:test'

import { readCode } from '../app/notebook/code.ts'
import { createNotebook } from '../app/notebook/records.ts'
import { DAY_EACH, DAY_TOTAL } from './limit.ts'
import { DAY_POSTS, SLOTS } from './lounge.ts'
import { EACH_MINUTE, WRITE_DAY } from './api.ts'
import { dynamoStore } from './dynamo.ts'
import { memoryStore } from './store.ts'
import { idOf, request, samsung, setUp, START, trade } from './testing.ts'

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
      if (!key.startsWith('book#')) return store.put(key, item)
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
  assert.equal((await act(code, { type: 'write', draft: { ...apple, rate: 1301 } })).status, 409)
  assert.equal((await act(code, { type: 'write', draft: { ...apple, rate: 1300 } })).status, 200)
  assert.equal((await call('PATCH', code, { type: 'write', draft: null })).status, 409)
  assert.equal((await call('PATCH', code, null)).status, 409)
})

void test('보고 적은 가격과 수익률은 서버에 남기지 않는다', async () => {
  const { call, act } = setUp()
  const { code } = await call('POST', '', {})
  await act(code, trade('buy', 70_000))
  for (const type of ['price', 'glance']) {
    const action = { type, symbol: samsung, price: 1, percent: 1 }
    assert.equal((await call('PATCH', code, action)).status, 409)
  }
  const { notebook } = await call('GET', code)
  assert.deepEqual(Object.keys(notebook), ['version', 'name', 'start', 'records', 'added'])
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

void test('운영자만 거래를 확인하고, 순위에서 빼고 다시 넣는다', async () => {
  const store = memoryStore()
  const owner = await setUp(store).open('운영자')
  const { call, open, act, checkList, person, judge, ranks } = setUp(store, idOf(owner))
  const code = await open('뻥튀기')
  const id = idOf(code)
  await act(code, trade('buy', 10_000))
  await act(code, trade('sell', 90_000, 9))
  await act(code, trade('sell', 9000, 1))
  const before = await call('GET', code)
  assert.deepEqual([(await call('GET', owner)).isOwner, before.isOwner], [true, false])

  const exclusion = { type: 'judge', id, records: [2], verdict: 'excluded' }
  assert.equal((await checkList(code)).status, 403)
  assert.equal((await person('', id)).status, 403)
  assert.equal((await judge(code, exclusion)).status, 403)
  assert.equal((await setUp(store).checkList(owner)).status, 403)

  const { people, doubts } = await checkList(owner)
  assert.deepEqual(
    people.map(({ name, left, doubtful, share }) => [name, left, doubtful, share]),
    [['뻥튀기', 1, 1, 0]],
  )
  assert.deepEqual(doubts[0]?.doubts, ['하루 안에 800% 올랐어요'])
  assert.equal((await judge(owner, { ...exclusion, records: [9] })).status, 409)
  assert.equal((await judge(owner, { ...exclusion, records: [] })).status, 400)
  assert.equal((await judge(owner, { ...exclusion, verdict: '?' })).status, 400)
  assert.equal((await judge(owner, { ...exclusion, id: 'NOBODY' })).status, 409)

  // 순위에서만 빠지고, 다시 넣을 수 있도록 목록에는 남는다.
  const after = await judge(owner, exclusion)
  assert.deepEqual(
    after.person?.sales.map(({ id: sale, state, profit, counted }) => [
      sale,
      state,
      profit,
      counted,
    ]),
    [
      [2, 'excluded', 720_000, 0],
      [3, 'new', -1000, -1000],
    ],
  )
  assert.deepEqual(await ranks(), [])
  assert.equal((await checkList(owner)).people.length, 1)
  const mine = await act(code, { type: 'rename', name: '새 이름' })
  assert.deepEqual(mine.excluded, [2])
  assert.deepEqual(mine.notebook.records, before.notebook.records)

  // 산 거래까지 맞다고 해야 다 본 것이 된다.
  await judge(owner, { ...exclusion, verdict: 'verified' })
  assert.deepEqual(await ranks(), [{ id, name: '새 이름', profit: 719_000 }])
  assert.equal((await checkList(owner)).people[0]?.share, 0)
  await judge(owner, { ...exclusion, records: [1, 2], verdict: 'verified' })
  const [done] = (await checkList(owner)).people
  assert.deepEqual([done?.left, done?.share], [0, 1])
  assert.equal((await checkList(owner)).doubts.length, 0)
  await judge(owner, { ...exclusion, verdict: 'new' })
  assert.equal((await checkList(owner)).people[0]?.left, 1)
})

void test('표시한 거래를 고치거나 지우면 표시도 사라진다', async () => {
  const store = memoryStore()
  const owner = await setUp(store).open()
  const { open, act, person, judge, ranks } = setUp(store, idOf(owner))
  const code = await open()
  const id = idOf(code)
  await act(code, trade('buy', 10_000))
  await act(code, trade('sell', 11_000))
  await judge(owner, { type: 'judge', id, records: [1, 2], verdict: 'verified' })
  assert.equal((await person(owner, id)).person?.sales[0]?.state, 'verified')
  const { draft } = trade('sell', 90_000)
  await act(code, { type: 'change', id: 2, draft })
  assert.equal((await person(owner, id)).person?.sales[0]?.state, 'new')

  await judge(owner, { type: 'judge', id, records: [2], verdict: 'excluded' })
  assert.deepEqual((await act(code, { type: 'erase', id: 2 })).excluded, [])
  await act(code, trade('sell', 11_000))
  assert.equal((await ranks())[0]?.profit, 10_000)
})

void test('비슷한 시각에 다른 사람이 적은 가격과 견주어 본다', async () => {
  const store = memoryStore()
  const owner = await setUp(store).open()
  const { open, act, person, judge, clock } = setUp(store, idOf(owner))
  const play = async (price: number) => {
    const code = await open(String(price))
    clock.now = START
    await act(code, trade('buy', price))
    clock.now = START + 30 * 60_000
    await act(code, trade('sell', 10_500))
    return idOf(code)
  }
  const saleOf = async (id: string) => (await person(owner, id)).person?.sales[0]
  const first = await play(10_000)
  await play(10_100)
  const alike = await saleOf(first)
  assert.deepEqual(alike?.doubts, [])
  assert.deepEqual(
    alike?.trades.map(({ agree }) => agree),
    [1, 1],
  )
  const liar = await play(9000)
  const odd = await saleOf(liar)
  assert.deepEqual(odd?.doubts, ['비슷한 때 다른 사람이 적은 가격과 11%까지 달라요'])
  assert.deepEqual(
    odd?.trades.map(({ agree }) => agree),
    [0, 2],
  )
  // 속인 거래를 빼고 나면, 그 가격 때문에 의심받던 사람도 풀린다.
  assert.equal((await saleOf(first))?.doubts.length, 1)
  await judge(owner, { type: 'judge', id: liar, records: [2], verdict: 'excluded' })
  assert.equal((await saleOf(first))?.doubts.length, 0)
})

void test('크게 번 거래만 뉴스가 되고, 고치거나 되돌리면 함께 바뀐다', async () => {
  const { call, act, news } = setUp()
  const { code } = await call('POST', '', { name: '민지' })
  await act(code, trade('buy', 100_000))
  await act(code, trade('sell', 129_999))
  assert.deepEqual((await news('')).articles, [])
  const { draft } = trade('sell', 130_000)
  await act(code, { type: 'change', id: 2, draft })
  const [first] = (await news('')).articles
  assert.deepEqual(
    [first?.name, first?.stock, first?.cost, first?.profit],
    ['민지', '삼성전자', 1_000_000, 300_000],
  )
  await act(code, { type: 'rename', name: '새 이름' })
  assert.equal((await news('')).articles[0]?.name, '새 이름')
  await act(code, { type: 'reset' })
  assert.deepEqual((await news('')).articles, [])
})

void test('하트는 한 사람이 하나, 댓글은 쓴 사람과 운영자만 지운다', async () => {
  const store = memoryStore()
  const owner = await setUp(store).open()
  const { call, act, news, judge, clock } = setUp(store, idOf(owner))
  const { code } = await call('POST', '', { name: '민지' })
  const { code: fan } = await call('POST', '', { name: '팬' })
  const { code: other } = await call('POST', '', {})
  await act(code, trade('buy', 100_000))
  await act(code, trade('sell', 200_000))
  const id = (await news('')).articles[0]?.id ?? ''

  assert.equal((await news('', { type: 'heart', news: id, isOn: true })).status, 401)
  assert.equal((await news(fan, { type: 'heart', news: 'none', isOn: true })).status, 409)
  await news(fan, { type: 'heart', news: id, isOn: true })
  await news(fan, { type: 'heart', news: id, isOn: true })
  await news(other, { type: 'heart', news: id, isOn: true })
  const seen = async (reader: string) => {
    const [article] = (await news(reader)).articles
    return [article?.hearts, article?.isHearted]
  }
  assert.deepEqual(
    [await seen(fan), await seen('')],
    [
      [2, true],
      [2, false],
    ],
  )
  await news(fan, { type: 'heart', news: id, isOn: false })
  assert.deepEqual(await seen(fan), [1, false])

  assert.equal((await news(fan, { type: 'comment', news: id, text: '  ' })).status, 409)
  await news(fan, { type: 'comment', news: id, text: ` 축하해요${'!'.repeat(300)}` })
  const { articles } = await news(fan, { type: 'comment', news: id, text: '비결이 뭐예요' })
  const [one, two] = articles[0]?.comments ?? []
  assert.deepEqual([one?.name, one?.text.length, one?.by], ['팬', 200, idOf(fan)])
  const remove = (comment = '') => ({ type: 'remove', news: id, comment }) as const
  assert.equal((await news(other, remove(one?.id))).status, 409)
  assert.equal((await news(fan, remove(one?.id))).status, 200)
  assert.equal((await news(owner, remove(two?.id))).articles[0]?.comments.length, 0)
  clock.now += 60_000
  for (let count = 0; count < 10; count += 1) {
    await news(fan, { type: 'comment', news: id, text: String(count) })
  }
  assert.equal((await news(fan, { type: 'comment', news: id, text: '하나 더' })).status, 409)

  // 운영자가 순위에서 뺀 거래는 뉴스에서도 내려가고, 다시 넣으면 댓글까지 돌아온다.
  const exclusion = { type: 'judge', id: idOf(code), records: [1], verdict: 'excluded' }
  await judge(owner, exclusion)
  assert.deepEqual((await news('')).articles, [])
  await judge(owner, { ...exclusion, verdict: 'new' })
  assert.equal((await news('')).articles[0]?.comments.length, 10)

  // 잡아 둔 뉴스에 단 글도, 공책을 지우면 함께 지운다.
  await judge(owner, exclusion)
  assert.equal((await call('DELETE', fan)).status, 200)
  await judge(owner, { ...exclusion, verdict: 'new' })
  assert.deepEqual((await news('')).articles[0]?.comments, [])

  // 되돌려서 아주 내려가면 댓글도 지운다.
  await act(code, { type: 'reset' })
  assert.equal((await store.get(`talk#${id}`))?.body, 'null')
})

void test('동시에 단 하트와 댓글을 잃지 않는다', async () => {
  const { call, act, news } = setUp()
  const { code } = await call('POST', '', {})
  await act(code, trade('buy', 100_000))
  await act(code, trade('sell', 200_000))
  const id = (await news('')).articles[0]?.id ?? ''
  await Promise.all([
    news(code, { type: 'heart', news: id, isOn: true }),
    news(code, { type: 'comment', news: id, text: '하나' }),
    news(code, { type: 'comment', news: id, text: '둘' }),
  ])
  const [article] = (await news('')).articles
  assert.deepEqual([article?.hearts, article?.comments.length], [1, 2])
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

void test('한곳에서 너무 자주 요청하면 막고, 1분 뒤에 풀린다', async () => {
  const { api, call, clock, ranks } = setUp()
  const { code } = await call('POST', '', {})
  const ask = async (address: string) =>
    (await api.notebook(request('/api/notebook', 'GET', code, undefined, address))).status
  for (let count = 0; count < EACH_MINUTE; count += 1) assert.equal(await ask('1.1.1.1'), 200)
  assert.equal(await ask('1.1.1.1'), 429)
  // 다른 곳에서 온 사람은 그대로 쓴다.
  assert.equal(await ask('2.2.2.2'), 200)
  assert.deepEqual(await ranks(), [])
  // IPv6는 앞 네 마디가 같으면 한곳으로 본다.
  for (let count = 0; count < EACH_MINUTE; count += 1) await ask(`2001:db8:1:2:${String(count)}::1`)
  assert.equal(await ask('2001:db8:1:2:ffff::9'), 429)
  clock.now += 60_000
  assert.equal(await ask('1.1.1.1'), 200)
})

void test('새 공책은 하루에 정해진 만큼만 만든다', async () => {
  const store = memoryStore()
  const { call, clock } = setUp(store)
  const make = async (address: string) => {
    clock.now += 10_000
    return (await call('POST', '', {}, address)).status
  }
  for (let count = 0; count < DAY_EACH; count += 1) assert.equal(await make('1.1.1.1'), 200)
  assert.equal(await make('1.1.1.1'), 429)
  assert.equal(await make('2.2.2.2'), 200)
  // 주소는 알아볼 수 없게 바꿔 적는다.
  assert.doesNotMatch((await store.get('quota'))?.body ?? '', /1\.1\.1\.1|2\.2\.2\.2/)

  // 여러 곳에서 와도 모두 합친 수를 넘지 않는다.
  const item = await store.get('quota')
  const body = item?.body.replace(/"total":\d+/, `"total":${String(DAY_TOTAL)}`) ?? ''
  await store.put('quota', { rev: (item?.rev ?? 0) + 1, body })
  assert.equal(await make('3.3.3.3'), 429)
  clock.now += 24 * 60 * 60_000
  assert.equal(await make('1.1.1.1'), 200)
})

void test('한 공책에 적는 횟수를 막되, 남이 틀린 열쇠로 막을 수는 없다', async () => {
  const store = memoryStore()
  const { open, act, clock } = setUp(store)
  const code = await open()
  const wrong = `${idOf(code)}${'0'.repeat(16)}`
  const rename = (key: string, name: string) => act(key, { type: 'rename', name })
  for (let count = 0; count < 40; count += 1) await rename(wrong, '남')
  assert.equal((await rename(wrong, '남')).status, 429)
  assert.equal((await rename(code, '나')).status, 200)
  for (let count = 0; count < 29; count += 1) await rename(code, String(count))
  assert.equal((await rename(code, '더')).status, 429)

  clock.now += 60_000
  for (let count = 30; count < WRITE_DAY; count += 1) {
    clock.now += 5000
    assert.equal((await rename(code, String(count))).status, 200)
  }
  clock.now += 60_000
  assert.equal((await rename(code, '더')).status, 429)
  clock.now += 24 * 60 * 60_000
  assert.equal((await rename(code, '내일')).notebook.name, '내일')
})

void test('터무니없이 큰 요청은 읽지 않는다', async () => {
  const { open, act } = setUp()
  const code = await open()
  const { draft } = trade('buy', 1000)
  const memo = '가'.repeat(9000)
  assert.equal((await act(code, { type: 'write', draft: { ...draft, memo } })).status, 409)
})

void test('라운지에 쓰고, 이어서 읽고, 내 글만 지운다', async () => {
  const { open, lounge, clock } = setUp()
  const [me, you] = [await open('나'), await open('너')]
  assert.deepEqual((await lounge('')).posts, [])
  assert.equal((await lounge('', { type: 'post', text: '안녕' })).status, 401)
  assert.equal((await lounge(me, { type: 'post', text: ' \n ' })).status, 409)
  const [first] = (await lounge(me, { type: 'post', text: ` 안녕${'!'.repeat(400)}` })).posts
  assert.deepEqual([first?.name, first?.by, first?.text.length], ['나', idOf(me), 300])

  // 두 쪽을 넘겨도 순서대로 이어서 읽힌다.
  for (let count = 1; count < 70; count += 1) {
    clock.now += 60 * 60_000
    const who = count % 2 ? me : you
    assert.equal((await lounge(who, { type: 'post', text: String(count) })).status, 200)
  }
  const newest = await lounge('')
  assert.equal(newest.posts.at(-1)?.text, '69')
  assert.match(newest.response.headers.get('Cache-Control') ?? '', /s-maxage/)
  const texts = newest.posts.map(({ text }) => text)
  for (let { older } = newest; older !== null;) {
    const page = await lounge('', older)
    texts.unshift(...page.posts.map(({ text }) => text))
    older = page.older
  }
  assert.deepEqual(
    texts.slice(1),
    Array.from({ length: 69 }, (_, index) => String(index + 1)),
  )

  const post = first?.id ?? ''
  assert.equal((await lounge(you, { type: 'remove', post })).status, 409)
  assert.deepEqual((await lounge(me, { type: 'remove', post })).posts, [])
  assert.equal((await lounge(me, { type: 'remove', post })).status, 409)
  assert.equal((await lounge(me, { type: 'remove', post: '어디?' })).status, 400)
  const { posts } = await lounge('', 0)
  assert.equal(posts[0]?.text, '1')
})

void test('라운지는 한 사람이 도배하지 못하고, 오래된 글부터 지워진다', async () => {
  const store = memoryStore()
  const { open, lounge, clock } = setUp(store)
  const code = await open()
  const post = (text: string) => lounge(code, { type: 'post', text })
  for (let count = 0; count < 5; count += 1) assert.equal((await post('도배')).status, 200)
  assert.equal((await post('도배')).status, 429)
  for (let count = 5; count < DAY_POSTS; count += 1) {
    clock.now += 60_000
    assert.equal((await post('도배')).status, 200)
  }
  clock.now += 60_000
  assert.match((await post('하나 더')).problem ?? '', /내일/)

  // 한 바퀴를 다 돈 것으로 하면, 맨 처음 쪽은 읽을 수 없고 새 글이 그 위에 적힌다.
  const rev = (await store.get('lounge'))?.rev ?? 0
  await store.put('lounge', { rev: rev + 1, body: JSON.stringify({ page: SLOTS }) })
  assert.deepEqual((await lounge('', 0)).posts, [])
  clock.now += 24 * 60 * 60_000
  await post('새 바퀴')
  assert.doesNotMatch((await store.get('lounge#0'))?.body ?? '', /도배/)
  assert.deepEqual(
    (await lounge('')).posts.map(({ text }) => text),
    ['새 바퀴'],
  )
})

void test('동시에 써도 하나도 잃지 않고, 쪽도 한 번만 넘어간다', async () => {
  const store = memoryStore()
  const { open, lounge } = setUp(store)
  const codes = await Promise.all(Array.from({ length: 8 }, () => open()))
  for (let round = 0; round < 4; round += 1) {
    const replies = await Promise.all(
      codes.map((code) => lounge(code, { type: 'post', text: String(round) })),
    )
    assert.deepEqual(
      replies.map(({ status }) => status),
      codes.map(() => 200),
    )
  }
  const { posts, older } = await lounge('')
  assert.deepEqual([posts.length, older], [32, null])
  assert.equal(new Set(posts.map(({ id }) => id)).size, 32)
  assert.equal((await store.get('lounge'))?.body, '{"page":1}')
})

void test('세 사람이 신고하면 가리고, 운영자가 지우거나 되돌린다', async () => {
  const store = memoryStore()
  const owner = await setUp(store).open('운영자')
  const { call, open, act, lounge, news, checkList, judge, ranks } = setUp(store, idOf(owner))
  const bad = await open('광고')
  const readers = await Promise.all([open(), open(), open(), open()])
  const [one, two, three, four] = readers
  const [post] = (await lounge(bad, { type: 'post', text: '리딩방 오세요' })).posts
  const report = { type: 'report', post: post?.id ?? '' } as const
  assert.equal((await lounge(bad, report)).status, 409)
  // 같은 사람이 여러 번 해도 한 번으로 센다.
  for (const code of [one, one, one, two]) await lounge(code, report)
  assert.equal((await lounge('')).posts[0]?.text, '리딩방 오세요')
  const [hidden] = (await lounge(three, report)).posts
  assert.deepEqual([hidden?.isHidden, hidden?.name, hidden?.text], [true, '', ''])
  assert.doesNotMatch(JSON.stringify((await lounge('')).posts), /리딩방|광고/)

  // 뉴스의 댓글도 같은 방법으로 신고한다.
  await act(bad, trade('buy', 100_000))
  await act(bad, trade('sell', 200_000))
  const story = (await news('')).articles[0]?.id ?? ''
  const [comment] =
    (await news(bad, { type: 'comment', news: story, text: '또 광고' })).articles[0]?.comments ?? []
  await news(one, { type: 'report', news: story, comment: comment?.id ?? '' })

  // 운영자에게는 원래 글과 신고한 사람이 보인다.
  assert.equal((await call('GET', owner)).waiting, 2)
  const { reported } = await checkList(owner)
  assert.deepEqual(
    reported.map(({ place, comment: { text }, reporters }) => [place, text, reporters.length]),
    [
      ['news', '또 광고', 1],
      ['lounge', '리딩방 오세요', 3],
    ],
  )

  // 괜찮다고 하면 다시 보이고, 또 신고해도 가려지지 않는다.
  assert.equal((await lounge(one, { type: 'clear', post: report.post })).status, 409)
  const [cleared] = (await lounge(owner, { type: 'clear', post: report.post })).posts
  assert.equal(cleared?.text, '리딩방 오세요')
  assert.equal((await lounge(four, report)).status, 409)
  await news(owner, { type: 'remove', news: story, comment: comment?.id ?? '' })
  assert.equal((await checkList(owner)).reported.length, 0)
  assert.equal((await call('GET', owner)).waiting, 0)

  // 막으면 쓸 수도 신고할 수도 없고, 이름이 가려진다.
  const mute = { type: 'mute', id: idOf(bad), isMuted: true }
  assert.equal((await judge(one, mute)).status, 403)
  assert.equal((await judge(owner, { ...mute, id: idOf(owner) })).status, 409)
  assert.equal((await judge(owner, mute)).person?.isMuted, true)
  assert.equal((await lounge(bad, { type: 'post', text: '또' })).status, 409)
  assert.equal((await news(bad, { type: 'comment', news: story, text: '또' })).status, 409)
  assert.deepEqual([(await ranks())[0]?.name, (await news('')).articles[0]?.name], ['', ''])
  assert.deepEqual((await checkList(owner)).muted, [{ id: idOf(bad), name: '광고' }])
  await judge(owner, { ...mute, isMuted: false })
  assert.equal((await ranks())[0]?.name, '광고')
  assert.deepEqual((await checkList(owner)).muted, [])
})

void test('공책을 지우면 남긴 글과 하트까지 모두 지운다', async () => {
  const store = memoryStore()
  const owner = await setUp(store).open()
  const { call, open, act, lounge, news, ranks } = setUp(store, idOf(owner))
  const [star, fan] = [await open('주인공'), await open('떠날사람')]
  for (const code of [star, fan]) {
    await act(code, trade('buy', 100_000))
    await act(code, trade('sell', 200_000))
  }
  const story = (await news('')).articles.find(({ name }) => name === '주인공')?.id ?? ''
  await news(fan, { type: 'heart', news: story, isOn: true })
  await news(fan, { type: 'comment', news: story, text: '떠나는 글' })
  await lounge(fan, { type: 'post', text: '떠나는 글' })
  const [post] = (await lounge(star, { type: 'post', text: '남는 글' })).posts
  await lounge(fan, { type: 'report', post: post?.id ?? '' })

  assert.equal((await call('DELETE', `${idOf(fan)}${'0'.repeat(16)}`)).status, 401)
  assert.equal((await call('DELETE', owner)).status, 409)
  assert.equal((await call('DELETE', fan)).status, 200)
  assert.equal((await call('GET', fan)).status, 401)
  assert.equal((await act(fan, { type: 'rename', name: '되살리기' })).status, 401)
  assert.deepEqual(
    (await ranks()).map(({ name }) => name),
    ['주인공'],
  )
  const [article, ...others] = (await news('')).articles
  assert.deepEqual([article?.hearts, article?.comments, others], [0, [], []])
  assert.deepEqual(
    (await lounge('')).posts.map(({ text }) => text),
    ['남는 글'],
  )
  for (const key of ['ranking', 'news', `talk#${story}`, 'lounge#0', `book#${idOf(fan)}`]) {
    const { body = '' } = (await store.get(key)) ?? {}
    assert.ok(!body.includes('떠나') && !body.includes(idOf(fan)), key)
  }
})

void test(
  'DynamoDB에서도 똑같이 동작한다',
  { skip: !process.env.DYNAMODB_ENDPOINT && 'DYNAMODB_ENDPOINT가 있을 때만' },
  async () => {
    const { call, act, ranks, lounge } = setUp(dynamoStore())
    const { code } = await call('POST', '', { name: '다이나모' })
    await Promise.all([act(code, trade('buy', 1000)), act(code, trade('buy', 2000))])
    await act(code, trade('sell', 3000, 20))
    assert.equal((await call('GET', code)).notebook.records.length, 3)
    assert.ok((await ranks()).some(({ name }) => name === '다이나모'))
    await lounge(code, { type: 'post', text: '안녕' })
    assert.ok((await lounge('')).posts.some(({ by }) => by === idOf(code)))
    assert.equal((await call('DELETE', code)).status, 200)
    assert.ok(!(await ranks()).some(({ name }) => name === '다이나모'))
    assert.ok(!(await lounge('')).posts.some(({ by }) => by === idOf(code)))
  },
)
