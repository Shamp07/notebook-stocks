import { koreanTime } from '../app/lib/clock.ts'
import { isObject } from '../app/notebook/records.ts'
import type { Store } from './store.ts'

/** 1달러에 몇 원인지와, 그 값이 발표된 날 */
export interface Rate {
  rate: number
  date: string
}

/** 저장해 둔 환율. `day`는 이 환율로 정한 한국 날짜 */
interface DayRate extends Rate {
  day: string
}

interface Services {
  store: Store
  fetchRate: () => Promise<Rate | null>
  now: () => number
}

const API = 'https://api.frankfurter.dev/v2/rate/USD/KRW'
const RATE = 'rate'
/** 새 환율을 받지 못했을 때 다시 해 보기까지 기다리는 시간 */
const RETRY_MS = 5 * 60 * 1000

function toRate(value: unknown): Rate | null {
  if (!isObject(value)) return null
  const { rate, date } = value
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) return null
  return typeof date === 'string' ? { rate, date } : null
}

export async function fetchRate(): Promise<Rate | null> {
  try {
    const response = await fetch(API, { signal: AbortSignal.timeout(3000) })
    return response.ok ? toRate(await response.json()) : null
  } catch {
    return null
  }
}

function readDayRate(body: string | undefined): DayRate | null {
  const value: unknown = JSON.parse(body ?? 'null')
  const rate = toRate(value)
  return rate && isObject(value) && typeof value.day === 'string'
    ? { ...rate, day: value.day }
    : null
}

/**
 * 하루에 하나, 모두에게 같은 환율. 그날 처음 쓰일 때 정해 저장하고 한국 시각 자정까지 바꾸지 않는다.
 * 새 환율을 받지 못하면 전날 것을 쓰고, 한 번도 받지 못했으면 null.
 */
export function createDayRate({ store, fetchRate: fetchNew, now }: Services) {
  let known: DayRate | null = null
  let retryAt = 0

  return async function readRate(): Promise<Rate | null> {
    const day = koreanTime(now()).slice(0, 10)
    if (known && (known.day === day || now() < retryAt)) return known

    const item = await store.get(RATE)
    known = readDayRate(item?.body)
    if (known?.day === day) return known

    const fresh = await fetchNew()
    if (!fresh) {
      retryAt = now() + RETRY_MS
      return known
    }
    const next = { ...fresh, day }
    if (await store.put(RATE, { rev: (item?.rev ?? 0) + 1, body: JSON.stringify(next) })) {
      known = next
    } else {
      // 다른 곳에서 먼저 정했으면 그것을 따른다.
      known = readDayRate((await store.get(RATE))?.body)
    }
    return known
  }
}
