import assert from 'node:assert/strict'
import { test } from 'node:test'

import { readReported } from './comments.ts'
import { gatherPosts, readLoungePage, withFront } from './lounge.ts'

const post = (id: string, at: string, text = id) => ({ id, by: 'AAAAAA', name: '', at, text })

const texts = (lists: Parameters<typeof gatherPosts>[0], removed: string[] = []) =>
  gatherPosts(lists, new Set(removed)).map(({ text }) => text)

void test('받은 글과 방금 쓴 글을 새것부터 하나로 모은다', () => {
  const [one, two, three] = [post('0-A', '10:00'), post('0-B', '10:01'), post('0-C', '10:02')]
  assert.deepEqual(texts([[one, two], [three]]), ['0-C', '0-B', '0-A'])
  // 서버의 답에 이미 있으면 한 번만 보인다.
  assert.deepEqual(texts([[one, two, three], [three]]), ['0-C', '0-B', '0-A'])
  assert.deepEqual(texts([[one], [post('0-A', '10:00', '가려짐')]]), ['가려짐'])
  assert.deepEqual(texts([[one, two]], ['0-A']), ['0-B'])
})

void test('앞쪽을 새로 읽으면 이어서 읽은 글은 두고, 지워진 글은 뺀다', () => {
  const [old, gone, stay, fresh] = [
    post('0-A', '10:00'),
    post('1-A', '10:01'),
    post('1-B', '10:02'),
    post('2-A', '10:03'),
  ]
  const front = { posts: [stay, fresh], older: 0 }
  assert.deepEqual(withFront([old, gone, stay], front), [old, stay, fresh])
  assert.deepEqual(withFront([old, gone, stay], { posts: [fresh], older: null }), [fresh])
})

void test('모양이 틀린 답은 버린다', () => {
  assert.deepEqual(readLoungePage(null), { posts: [], older: null })
  const page = { posts: [post('0-A', '10:00'), { id: 1 }], older: 'x' }
  assert.deepEqual(readLoungePage(page), { posts: [post('0-A', '10:00')], older: null })
  const comment = post('0-A', '10:00')
  assert.deepEqual(readReported([{ place: 'lounge', news: '', comment, reporters: ['B', 1] }, 1]), [
    { place: 'lounge', news: '', comment, reporters: ['B'] },
  ])
})
