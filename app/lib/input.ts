import { formatNumber } from './format'

/** 원처럼 소수점이 없는 칸에 적은 글에서 숫자만 남긴다. */
export function digitsOf(text: string): string {
  return text.replace(/\D/g, '').replace(/^0+/, '').slice(0, 10)
}

/** 달러나 주식 수처럼 소수점이 있는 칸에 적은 글을 `places`자리까지 남긴다. */
export function decimalOf(text: string, places: number): string {
  const [whole = '', ...rest] = text.replace(/[^\d.]/g, '').split('.')
  const head = whole.slice(0, 7)
  return rest.length > 0 ? `${head}.${rest.join('').slice(0, places)}` : head
}

export function withCommas(digits: string): string {
  return digits && formatNumber(Number(digits))
}
