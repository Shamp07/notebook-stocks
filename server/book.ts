import { createHash, randomInt, timingSafeEqual } from 'node:crypto'

import { LETTERS, readCode } from '../app/notebook/code.ts'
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
}

/** 동시에 바뀌었을 때 다시 해 보는 횟수 */
export const RETRIES = 5
/** DynamoDB 한 칸은 400KB까지다. */
export const BOOK_MAX = 350_000

export const keyOf = (id: string): string => `book#${id}`
export const hashOf = (key: string): string => createHash('sha256').update(key).digest('hex')

export function pick(length: number): string {
  return Array.from({ length }, () => LETTERS[randomInt(LETTERS.length)]).join('')
}

export function fail(status: number, problem: string): Response {
  return Response.json({ problem }, { status, headers: { 'Cache-Control': 'no-store' } })
}

export function readBook(body: string): Book | null {
  const value: unknown = JSON.parse(body)
  if (!isObject(value) || typeof value.hash !== 'string') return null
  const notebook = parseNotebook(JSON.stringify(value.notebook))
  if (!notebook) return null
  const excluded = Array.isArray(value.excluded)
    ? value.excluded.filter((id) => typeof id === 'number')
    : []
  return { hash: value.hash, notebook, isImported: value.isImported === true, excluded }
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    const text = await request.text()
    return text.length > BOOK_MAX ? null : JSON.parse(text)
  } catch {
    return null
  }
}

/** 요청에 적힌 코드가 맞으면 그 공책을 준다. */
export async function open(store: Store, request: Request) {
  const code = readCode(request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? '')
  if (!code) return null
  const item = await store.get(keyOf(code.id))
  const book = item && readBook(item.body)
  if (!book) return null
  const isOwner = timingSafeEqual(Buffer.from(hashOf(code.key)), Buffer.from(book.hash))
  return isOwner ? { id: code.id, rev: item.rev, book } : null
}
