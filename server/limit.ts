import { createHmac, randomBytes } from 'node:crypto'

import { koreanTime } from '../app/lib/clock.ts'
import { isObject } from '../app/notebook/records.ts'
import { update } from './book.ts'
import type { Store } from './store.ts'

export const MINUTE = 60_000

/** 한 번에 기억하는 주소의 수. 넘치면 모두 잊고 다시 센다. */
const KEYS_MAX = 5000

/**
 * 요청이 온 주소. Vercel이 적어 주므로 보낸 사람이 꾸밀 수 없다.
 * IPv6는 한 집에서 셀 수 없이 많이 쓰므로 앞 네 마디만 본다.
 */
export function addressOf(request: Request): string {
  const { headers } = request
  const [ip = ''] = (headers.get('x-real-ip') ?? headers.get('x-forwarded-for') ?? '').split(',')
  return ip.includes(':') ? ip.trim().split(':').slice(0, 4).join(':') : ip.trim()
}

/** 짧은 시간의 횟수 제한. 이 서버의 기억에만 두어 DB를 쓰지 않고, 1분마다 지난 것을 잊는다. */
export function createThrottle(now: () => number) {
  const hits = new Map<string, { until: number; count: number }>()
  let sweepAt = 0

  return function isBusy(key: string, limit: number, windowMs: number): boolean {
    const time = now()
    if (time >= sweepAt) {
      for (const [old, { until }] of hits) if (until <= time) hits.delete(old)
      sweepAt = time + MINUTE
    }
    const hit = hits.get(key)
    if (hit && hit.until > time) {
      hit.count += 1
      return hit.count > limit
    }
    if (hits.size >= KEYS_MAX) hits.clear()
    hits.set(key, { until: time + windowMs, count: 1 })
    return limit < 1
  }
}

const QUOTA = 'quota'
/** 한 주소에서 하루에 만들 수 있는 공책. 학교나 회사는 여럿이 한 주소를 쓰므로 넉넉히 둔다. */
export const DAY_EACH = 30
/** 모두 합쳐 하루에 만들 수 있는 공책 */
export const DAY_TOTAL = 2000

interface Quota {
  day: string
  /** 주소를 알아볼 수 없게 섞는 값. 날마다 바뀐다. */
  salt: string
  total: number
  /** 섞은 주소마다 만든 수 */
  by: Record<string, number>
}

function readQuota(body: string | null, day: string): Quota {
  const value: unknown = JSON.parse(body ?? 'null')
  const fresh = { day, salt: randomBytes(16).toString('hex'), total: 0, by: {} }
  if (!isObject(value) || value.day !== day || typeof value.salt !== 'string') return fresh
  const { salt, total, by } = value
  if (typeof total !== 'number' || !isObject(by)) return fresh
  const counts = Object.entries(by).filter(
    (entry): entry is [string, number] => typeof entry[1] === 'number',
  )
  return { day, salt, total, by: Object.fromEntries(counts) }
}

/**
 * 오늘 새 공책을 하나 더 만들어도 되는지 보고, 되면 센다.
 * 칸 하나를 날마다 새로 쓰므로 저장하는 양이 늘지 않고, 전날의 주소도 남지 않는다.
 * 한꺼번에 너무 많이 몰려 세지 못했으면 null.
 */
export async function takeNotebook(
  store: Store,
  address: string,
  now: number,
): Promise<boolean | null> {
  const day = koreanTime(now).slice(0, 10)
  const done = await update<boolean>(store, QUOTA, (body) => {
    const { salt, total, by } = readQuota(body, day)
    const who = createHmac('sha256', salt).update(address).digest('hex').slice(0, 16)
    const own = by[who] ?? 0
    if (total >= DAY_TOTAL || own >= DAY_EACH) return [null, false]
    const next: Quota = { day, salt, total: total + 1, by: { ...by, [who]: own + 1 } }
    return [JSON.stringify(next), true]
  })
  return done && done.result
}
