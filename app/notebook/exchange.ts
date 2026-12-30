import { useEffect, useState } from 'react'

/** 1달러가 몇 원인지. 중앙은행 등이 발표한 값을 모은 것으로 하루에 한 번 바뀐다. */
export interface Rate {
  won: number
  /** 환율이 발표된 날. `2026-12-29` */
  date: string
}

const API = 'https://api.frankfurter.dev/v2/rate/USD/KRW'
const KEY = 'notebook-stocks-rate'
const FRESH_MS = 60 * 60 * 1000

let latest: { since: number; rate: Promise<Rate | null> } | null = null

function toRate(value: unknown): Rate | null {
  if (typeof value !== 'object' || value === null) return null
  if (!('rate' in value) || !('date' in value)) return null
  const { rate, date } = value
  if (typeof rate !== 'number' || !(rate > 0) || typeof date !== 'string') return null
  return { won: rate, date }
}

function readSaved(): Rate | null {
  try {
    return toRate(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch {
    return null
  }
}

async function request(): Promise<Rate | null> {
  try {
    const response = await fetch(API, { signal: AbortSignal.timeout(8000) })
    const rate = response.ok ? toRate(await response.json()) : null
    if (rate) {
      localStorage.setItem(KEY, JSON.stringify({ rate: rate.won, date: rate.date }))
      return rate
    }
  } catch {
    // 아래에서 전에 받아 둔 환율을 쓴다.
  }
  latest = null
  return readSaved()
}

function load(): Promise<Rate | null> {
  if (!latest || Date.now() - latest.since > FRESH_MS) {
    latest = { since: Date.now(), rate: request() }
  }
  return latest.rate
}

/** 가장 최근 환율. 불러오는 동안은 undefined, 불러오지 못하면 null. */
export function useRate(): Rate | null | undefined {
  const [rate, setRate] = useState<Rate | null>()

  useEffect(() => {
    let isCurrent = true
    void load().then((value) => {
      if (isCurrent) setRate(value)
    })
    return () => {
      isCurrent = false
    }
  }, [])

  return rate
}

export function formatRate(won: number): string {
  return `${won.toLocaleString('ko-KR', { maximumFractionDigits: 1 })}원`
}
