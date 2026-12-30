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
