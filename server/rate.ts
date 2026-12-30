const API = 'https://api.frankfurter.dev/v2/rate/USD/KRW'
const FRESH_MS = 60 * 60 * 1000

let latest: { since: number; won: number } | null = null

/** 1달러에 몇 원인지. 한 번도 불러오지 못했으면 null. */
export async function readRate(): Promise<number | null> {
  if (latest && Date.now() - latest.since < FRESH_MS) return latest.won
  try {
    const response = await fetch(API, { signal: AbortSignal.timeout(3000) })
    const value: unknown = await response.json()
    if (typeof value === 'object' && value && 'rate' in value && typeof value.rate === 'number') {
      latest = { since: Date.now(), won: value.rate }
    }
  } catch {
    // 전에 받아 둔 환율을 쓴다.
  }
  return latest?.won ?? null
}
