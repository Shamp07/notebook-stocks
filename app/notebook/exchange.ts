import { useEffect, useState } from 'react'

import { koreanTime } from '../lib/clock'

/** 1달러가 몇 원인지. 서버가 하루에 하나를 정하고, 그날은 모두가 같은 값을 쓴다. */
export interface Rate {
  won: number
  /** 환율이 발표된 날. `2026-12-29` */
  date: string
}

const API = '/api/rate'
const KEY = 'notebook-stocks-rate'

let latest: { day: string; rate: Promise<Rate | null> } | null = null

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
  const day = koreanTime(Date.now()).slice(0, 10)
  if (latest?.day !== day) latest = { day, rate: request() }
  return latest.rate
}

/** 가장 최근 환율. 불러오는 동안은 undefined, 불러오지 못하면 null. */
export function useRate(): Rate | null | undefined {
  const [rate, setRate] = useState<Rate | null>()

  useEffect(() => {
    let isCurrent = true
    const read = () => {
      if (document.visibilityState === 'hidden') return
      void load().then((value) => {
        if (isCurrent) setRate(value)
      })
    }
    read()
    // 날이 바뀐 뒤 돌아오면 새 환율을 쓴다.
    document.addEventListener('visibilitychange', read)
    return () => {
      isCurrent = false
      document.removeEventListener('visibilitychange', read)
    }
  }, [])

  return rate
}

export function formatRate(won: number): string {
  return `${won.toLocaleString('ko-KR', { maximumFractionDigits: 1 })}원`
}
