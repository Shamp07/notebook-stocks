import { useSyncExternalStore } from 'react'

/** 1달러가 몇 원인지. 서버가 한 시간에 하나를 정하고, 모두가 같은 값을 쓴다. */
export interface Rate {
  won: number
  /** 바로 앞의 환율과, 그것이 몇 시간 전 것인지. 견줄 것이 없으면 null */
  before: { won: number; hoursAgo: number } | null
}

const KEY = 'notebook-stocks-rate'
/** 새 환율을 받을 때가 됐는지 보는 간격 */
const TICK_MS = 15_000
const RETRY_MS = 60_000

/** 불러오는 동안은 undefined, 불러오지 못하면 null */
let current: Rate | null | undefined
let refreshAt = 0
let loading: Promise<void> | null = null
let timer = 0
const listeners = new Set<() => void>()

function toBefore(value: unknown): Rate['before'] {
  if (typeof value !== 'object' || value === null) return null
  if (!('rate' in value) || !('hoursAgo' in value)) return null
  const { rate, hoursAgo } = value
  if (typeof rate !== 'number' || !(rate > 0) || typeof hoursAgo !== 'number') return null
  return { won: rate, hoursAgo }
}

function toRate(value: unknown): Rate | null {
  if (typeof value !== 'object' || value === null || !('rate' in value)) return null
  if (typeof value.rate !== 'number' || !(value.rate > 0)) return null
  return { won: value.rate, before: 'before' in value ? toBefore(value.before) : null }
}

function readSaved(): Rate | null {
  try {
    return toRate(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch {
    return null
  }
}

/** `isFresh`면 Vercel이 몇 초 동안 돌려 쓰는 답 대신 서버에 새로 묻는다. */
async function request(isFresh: boolean): Promise<void> {
  let next = current ?? null
  let wait = RETRY_MS
  try {
    const path = isFresh ? `/api/rate?after=${String(Date.now())}` : '/api/rate'
    const response = await fetch(path, { signal: AbortSignal.timeout(8000) })
    const value: unknown = response.ok ? await response.json() : null
    const rate = toRate(value)
    if (rate) {
      next = rate
      if (typeof value === 'object' && value && 'refreshIn' in value) {
        // 정각에 맞춰 묻되, 서버의 시계가 조금 늦어도 새것을 받도록 잠깐 더 기다린다.
        wait = Number(value.refreshIn) + 2000 || RETRY_MS
      }
      localStorage.setItem(KEY, JSON.stringify({ rate: rate.won }))
    }
  } catch {
    // 아래에서 전에 받아 둔 환율을 쓴다.
  }
  current = next ?? readSaved()
  refreshAt = Date.now() + wait
  listeners.forEach((listener) => {
    listener()
  })
}

/** 서버의 환율을 다시 읽는다. */
export function refreshRate(isFresh = false): Promise<void> {
  loading ??= request(isFresh).finally(() => {
    loading = null
  })
  return loading
}

function check(): void {
  if (document.visibilityState === 'visible' && Date.now() >= refreshAt) void refreshRate()
}

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) {
    timer = window.setInterval(check, TICK_MS)
    document.addEventListener('visibilitychange', check)
  }
  listeners.add(listener)
  check()
  return () => {
    listeners.delete(listener)
    if (listeners.size > 0) return
    window.clearInterval(timer)
    document.removeEventListener('visibilitychange', check)
  }
}

/** 지금 환율. 화면을 열어 두면 새 환율이 나올 때 저절로 바뀐다. */
export function useRate(): Rate | null | undefined {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => undefined,
  )
}

export function formatRate(won: number): string {
  return `${won.toLocaleString('ko-KR', { maximumFractionDigits: 2 })}원`
}
