import { koreanTime } from '../app/lib/clock.ts'
import { isObject } from '../app/notebook/records.ts'
import type { Store } from './store.ts'

/** 저장해 둔 환율. `hour`는 이 환율로 정한 한국 시각. 예: `2026-12-31T14` */
interface HourRate {
  rate: number
  hour: string
  /** 바로 앞에 정했던 환율. 그 사이에 아무도 오지 않았으면 몇 시간 전 것일 수 있다. */
  before: { rate: number; hour: string } | null
}

interface Services {
  store: Store
  /** 지금 1달러에 몇 원인지. 받지 못하면 null */
  fetchRate: () => Promise<number | null>
  now: () => number
}

/** 모두가 함께 쓰는 환율과, 다시 물어볼 때까지 남은 시간 */
export interface CurrentRate {
  rate: number | null
  /** 바로 앞의 환율과, 그것이 몇 시간 전 것인지 */
  before: { rate: number; hoursAgo: number } | null
  refreshIn: number
}

const HOUR_MS = 60 * 60 * 1000
/** 새 환율을 받지 못했을 때 다시 해 보기까지 기다리는 시간 */
const RETRY_MS = 5 * 60 * 1000

const isRate = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0

async function read(url: string): Promise<Record<string, unknown> | null> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(3000) })
    if (!response.ok) {
      // 주소에는 App ID가 있으므로 적지 않는다.
      console.error('환율을 받지 못했습니다.', response.status)
      return null
    }
    const value: unknown = await response.json()
    return isObject(value) ? value : null
  } catch {
    return null
  }
}

/** App ID가 있으면 한 시간마다 바뀌는 Open Exchange Rates, 없으면 하루에 한 번 바뀌는 Frankfurter */
export async function fetchRate(): Promise<number | null> {
  const appId = process.env.OPENEXCHANGERATES_APP_ID
  if (!appId) {
    const value = await read('https://api.frankfurter.dev/v2/rate/USD/KRW')
    return isRate(value?.rate) ? value.rate : null
  }
  const query = new URLSearchParams({ app_id: appId, symbols: 'KRW' })
  const value = await read(`https://openexchangerates.org/api/latest.json?${query.toString()}`)
  const won = value?.base === 'USD' && isObject(value.rates) ? value.rates.KRW : null
  return isRate(won) ? Math.round(won * 100) / 100 : null
}

function readHourRate(body: string | undefined): HourRate | null {
  const value: unknown = JSON.parse(body ?? 'null')
  if (!isObject(value) || !isRate(value.rate) || typeof value.hour !== 'string') return null
  const { rate, hour, before } = value
  if (!isObject(before) || !isRate(before.rate) || typeof before.hour !== 'string') {
    return { rate, hour, before: null }
  }
  return { rate, hour, before: { rate: before.rate, hour: before.hour } }
}

function hoursBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}:00:00Z`) - Date.parse(`${from}:00:00Z`)) / HOUR_MS)
}

/**
 * 한 시간에 하나, 모두에게 같은 환율. 그 시간에 처음 쓰일 때 정해 저장하고 다음 정각까지 바꾸지 않는다.
 * 새 환율을 받지 못하면 전 것을 쓰고, 한 번도 받지 못했으면 null.
 */
export function createHourRate({ store, fetchRate: fetchNew, now }: Services) {
  // 미리 보기에는 App ID가 없을 수 있다. 같은 표를 쓰는 실제 사이트에 다른 곳의 환율이 섞이지 않게 나눠 둔다.
  const key = process.env.OPENEXCHANGERATES_APP_ID ? 'rate#market' : 'rate#daily'
  let known: HourRate | null = null
  let retryAt = 0

  async function load(hour: string): Promise<void> {
    const item = await store.get(key)
    known = readHourRate(item?.body)
    if (known?.hour === hour) return

    const rate = await fetchNew()
    if (rate === null) {
      retryAt = now() + RETRY_MS
      return
    }
    const next = { rate, hour, before: known && { rate: known.rate, hour: known.hour } }
    if (await store.put(key, { rev: (item?.rev ?? 0) + 1, body: JSON.stringify(next) })) {
      known = next
    } else {
      // 다른 곳에서 먼저 정했으면 그것을 따른다.
      known = readHourRate((await store.get(key))?.body)
    }
  }

  return async function readRate(): Promise<CurrentRate> {
    const time = now()
    const hour = koreanTime(time).slice(0, 13)
    if (known?.hour !== hour && !(known && time < retryAt)) await load(hour)
    return {
      rate: known?.rate ?? null,
      before: known?.before
        ? { rate: known.before.rate, hoursAgo: hoursBetween(known.before.hour, known.hour) }
        : null,
      refreshIn: known?.hour === hour ? HOUR_MS - (time % HOUR_MS) : RETRY_MS,
    }
  }
}
