/** 거래한 때에 그 시장이 열려 있었는지. 공휴일은 모른다. */
import { marketOf } from './stocks.ts'

const HOUR = 60 * 60 * 1000

const newYork = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

/** 시장이 있는 곳의 시각. 계산하기 쉽게 UTC인 것처럼 다룬다. */
function localTime(symbol: string, at: string): Date {
  if (marketOf(symbol) === 'kr') return new Date(`${at}Z`)
  const parts = Object.fromEntries(
    newYork.formatToParts(new Date(`${at}+09:00`)).map(({ type, value }) => [type, value]),
  )
  const { year = '', month = '', day = '', hour = '', minute = '' } = parts
  return new Date(`${year}-${month}-${day}T${hour}:${minute}Z`)
}

export interface MarketTime {
  /** 뉴욕 시각. 국내 주식이면 null */
  local: string | null
  /** 정규장이 열려 있었는지 */
  isOpen: boolean
}

export function marketTimeOf(symbol: string, at: string): MarketTime {
  const time = localTime(symbol, at)
  const isKorean = marketOf(symbol) === 'kr'
  const day = time.getUTCDay()
  const minutes = time.getUTCHours() * 60 + time.getUTCMinutes()
  const [from, to] = isKorean ? [9 * 60, 15 * 60 + 30] : [9 * 60 + 30, 16 * 60]
  return {
    local: isKorean ? null : time.toISOString().slice(0, 16),
    isOpen: day >= 1 && day <= 5 && minutes >= from && minutes < to,
  }
}

/**
 * 시간 외 거래까지 모두 멈춘 때인지. 멈췄으면 그 쉬는 동안을 가리키는 날짜를, 아니면 null을 준다.
 * 날짜가 같은 두 거래는 가격이 같아야 한다.
 * 국내는 평일 8시부터 20시까지, 미국은 일요일 20시부터 금요일 20시까지 쉬지 않는다고 본다.
 */
export function closedSpanOf(symbol: string, at: string): string | null {
  const time = localTime(symbol, at)
  const isKorean = marketOf(symbol) === 'kr'
  const isClosed = (moment: Date): boolean => {
    const day = moment.getUTCDay()
    const hour = moment.getUTCHours()
    if (isKorean) return day === 0 || day === 6 || hour < 8 || hour >= 20
    return day === 6 || (day === 5 && hour >= 20) || (day === 0 && hour < 20)
  }
  if (Number.isNaN(time.getTime()) || !isClosed(time)) return null
  // 다시 열리는 때까지 한 시간씩 넘겨 본다. 길어야 사흘이다.
  let next = time.getTime()
  while (isClosed(new Date(next))) next += HOUR
  return new Date(next).toISOString().slice(0, 10)
}
