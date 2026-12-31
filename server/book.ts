import { createHash, randomInt, timingSafeEqual } from 'node:crypto'
import { setTimeout } from 'node:timers/promises'

import { type Code, LETTERS, readCode } from '../app/notebook/code.ts'
import { isObject, type Notebook, parseNotebook } from '../app/notebook/records.ts'
import type { Store } from './store.ts'

/** 저장하는 공책 */
export interface Book {
  /** 열쇠의 SHA-256. 열쇠는 저장하지 않는다. */
  hash: string
  notebook: Notebook
  /** 브라우저에만 저장하던 때의 기록이 섞였는지. 확인할 수 없어 순위에서 뺀다. */
  isImported: boolean
  /** 운영자가 순위에서 뺀 거래의 id */
  excluded: number[]
  /** 운영자가 그래프와 견주어 맞다고 본 거래의 id */
  verified: number[]
  /** 운영자가 댓글과 라운지 글쓰기를 막았는지 */
  isMuted: boolean
  /** 마지막으로 적은 날과 그날 적은 횟수. 끝없이 적어 저장 비용이 늘지 않게 한다. */
  writes: { day: string; count: number }
}

/** 서버의 여러 부분이 함께 쓰는 것 */
export interface Context {
  store: Store
  now: () => number
  /** 순위와 신고를 확인할 수 있는 공책의 번호. 없으면 아무도 못 한다. */
  ownerId?: string | undefined
  /** `key`가 `windowMs` 안에 `limit`번을 넘겼는지 */
  isBusy: (key: string, limit: number, windowMs: number) => boolean
}

/** 동시에 바뀌었을 때 다시 해 보는 횟수 */
const RETRIES = 8
/** DynamoDB 한 칸은 400KB까지다. */
export const BOOK_MAX = 350_000
/** 요청 하나의 글자 수. 처음 만들 때만 전에 적은 기록을 함께 보낸다. */
export const REQUEST_MAX = 8000

export const keyOf = (id: string): string => `book#${id}`
export const hashOf = (key: string): string => createHash('sha256').update(key).digest('hex')

export function pick(length: number): string {
  return Array.from({ length }, () => LETTERS[randomInt(LETTERS.length)]).join('')
}

const PRIVATE = { 'Cache-Control': 'no-store' }

/** 한 사람에게만 맞는 답 */
export const reply = (value: unknown): Response => Response.json(value, { headers: PRIVATE })

/** 모두에게 같은 답. 몇 초 동안은 Vercel이 대신 답해 함수와 DB를 아낀다. */
export function replyToAll(value: unknown, seconds: number): Response {
  const cache = `public, max-age=0, s-maxage=${String(seconds)}, stale-while-revalidate=30`
  return Response.json(value, { headers: { 'Cache-Control': cache } })
}

export function fail(status: number, problem: string): Response {
  return Response.json({ problem }, { status, headers: PRIVATE })
}

export const WRONG = '보낸 내용이 올바르지 않아요.'
export const NO_CODE = '코드가 맞지 않아요.'
export const CROWDED = '다른 곳에서 함께 바꾸고 있어요. 다시 해 주세요.'

const numbersOf = (value: unknown): number[] =>
  Array.isArray(value) ? value.filter((id) => typeof id === 'number') : []

/** 지운 공책이거나 읽을 수 없으면 null */
export function readBook(body: string | null): Book | null {
  const value: unknown = JSON.parse(body ?? 'null')
  if (!isObject(value) || typeof value.hash !== 'string') return null
  const notebook = parseNotebook(JSON.stringify(value.notebook))
  if (!notebook) return null
  const { hash, isImported, isMuted, writes } = value
  const hasWrites =
    isObject(writes) && typeof writes.day === 'string' && typeof writes.count === 'number'
  return {
    hash,
    notebook,
    isImported: isImported === true,
    excluded: numbersOf(value.excluded),
    verified: numbersOf(value.verified),
    isMuted: isMuted === true,
    writes: hasWrites
      ? { day: String(writes.day), count: Number(writes.count) }
      : { day: '', count: 0 },
  }
}

export async function readJson(request: Request, max = REQUEST_MAX): Promise<unknown> {
  try {
    if (Number(request.headers.get('Content-Length') ?? 0) > max * 4) return null
    const text = await request.text()
    return text.length > max ? null : JSON.parse(text)
  } catch {
    return null
  }
}

/**
 * 저장소의 한 칸을 고친다. 그 사이에 다른 곳에서 바꿨으면 새로 읽어 다시 한다.
 * `change`가 글 대신 null을 주면 저장하지 않는다. 끝내 고치지 못하면 null.
 */
export async function update<T>(
  store: Store,
  key: string,
  change: (body: string | null) => [body: string | null, result: T],
): Promise<{ result: T } | null> {
  for (let attempt = 0; attempt < RETRIES; attempt += 1) {
    // 부딪힌 사람끼리 또 부딪히지 않도록 저마다 조금씩, 갈수록 오래 기다린다.
    if (attempt > 0) await setTimeout(Math.random() * 5 * 2 ** attempt)
    const item = await store.get(key)
    const [body, result] = change(item?.body ?? null)
    if (body === null) return { result }
    if (await store.put(key, { rev: (item?.rev ?? 0) + 1, body })) return { result }
  }
  return null
}

export function codeOf(request: Request): Code | null {
  return readCode(request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? '')
}

/** 열쇠가 맞으면 공책을 준다. */
export function unlock(body: string | null, key: string): Book | null {
  const book = readBook(body)
  if (!book) return null
  return timingSafeEqual(Buffer.from(hashOf(key)), Buffer.from(book.hash)) ? book : null
}

/** 요청에 적힌 코드가 맞으면 그 공책을 준다. */
export async function open(store: Store, request: Request) {
  const code = codeOf(request)
  if (!code) return null
  const item = await store.get(keyOf(code.id))
  const book = unlock(item?.body ?? null, code.key)
  return book ? { id: code.id, book } : null
}
