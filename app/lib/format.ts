const number = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 })

export type Direction = 'up' | 'down' | 'flat'

export function directionOf(value: number): Direction {
  if (value > 0) return 'up'
  return value < 0 ? 'down' : 'flat'
}

export function formatNumber(value: number): string {
  return number.format(value)
}

export function formatWon(value: number): string {
  return `${number.format(value)}원`
}

function signOf(value: number): string {
  if (value > 0) return '+'
  return value < 0 ? '−' : ''
}

export function formatSignedWon(value: number): string {
  const rounded = Math.round(value)
  return `${signOf(rounded)}${number.format(Math.abs(rounded))}원`
}

export function formatPercent(ratio: number): string {
  const percent = Math.round(ratio * 1000) / 10
  return `${signOf(percent)}${Math.abs(percent).toFixed(1)}%`
}

const dollar = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatMoney(value: number, currency: 'KRW' | 'USD'): string {
  if (currency === 'KRW') return formatWon(value)
  return `${value < 0 ? '−' : ''}$${dollar.format(Math.abs(value))}`
}

/** 소수점으로 산 주식은 넷째 자리까지, 아주 적으면 여섯째 자리까지 */
export function formatShares(value: number): string {
  return value.toLocaleString('ko-KR', { maximumFractionDigits: value < 0.01 ? 6 : 4 })
}

/** `2026-12-29`를 `12월 29일`로 */
export function formatDate(date: string): string {
  const [, month, day] = date.split('-')
  return `${String(Number(month))}월 ${String(Number(day))}일`
}

/** `2027-01-05T10:30:15`를 `1월 5일 10:30:15`로 */
export function formatTime(at: string): string {
  const [date = '', time = ''] = at.split('T')
  const [year, month, day] = date.split('-')
  const prefix = Number(year) === new Date().getFullYear() ? '' : `${year ?? ''}년 `
  return `${prefix}${String(Number(month))}월 ${String(Number(day))}일 ${time}`
}

/** 하루가 지나지 않은 글은 `5분 전`처럼, 지난 글은 날짜와 시각으로 */
export function formatAgo(at: string, now: string): string {
  const minutes = Math.floor((Date.parse(`${now}Z`) - Date.parse(`${at}Z`)) / 60_000)
  if (minutes < 1) return '방금'
  if (minutes < 60) return `${String(minutes)}분 전`
  if (minutes < 24 * 60) return `${String(Math.floor(minutes / 60))}시간 전`
  return formatTime(at.slice(0, 16))
}
