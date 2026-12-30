export interface Stock {
  /** TradingView 종목 기호. 예: KRX:005930, NASDAQ:AAPL */
  symbol: string
  name: string
}

export type Market = 'kr' | 'us'
export type Currency = 'KRW' | 'USD'

export const exchanges = [
  { id: 'NASDAQ', label: '나스닥' },
  { id: 'NYSE', label: '뉴욕' },
  { id: 'AMEX', label: '아멕스' },
  { id: 'KRX', label: '국내' },
] as const

export const defaultStocks: Stock[] = [
  { symbol: 'KRX:005930', name: '삼성전자' },
  { symbol: 'KRX:000660', name: 'SK하이닉스' },
  { symbol: 'KRX:373220', name: 'LG에너지솔루션' },
  { symbol: 'KRX:005380', name: '현대차' },
  { symbol: 'KRX:000270', name: '기아' },
  { symbol: 'KRX:035420', name: 'NAVER' },
  { symbol: 'KRX:035720', name: '카카오' },
  { symbol: 'KRX:068270', name: '셀트리온' },
  { symbol: 'KRX:105560', name: 'KB금융' },
  { symbol: 'KRX:005490', name: 'POSCO홀딩스' },
  { symbol: 'KRX:012450', name: '한화에어로스페이스' },
  { symbol: 'KRX:247540', name: '에코프로비엠' },
  { symbol: 'NASDAQ:AAPL', name: '애플' },
  { symbol: 'NASDAQ:NVDA', name: '엔비디아' },
  { symbol: 'NASDAQ:TSLA', name: '테슬라' },
  { symbol: 'NASDAQ:MSFT', name: '마이크로소프트' },
  { symbol: 'NASDAQ:GOOGL', name: '알파벳(구글)' },
  { symbol: 'NASDAQ:AMZN', name: '아마존' },
  { symbol: 'NASDAQ:META', name: '메타' },
  { symbol: 'NASDAQ:AMD', name: 'AMD' },
  { symbol: 'NASDAQ:NFLX', name: '넷플릭스' },
  { symbol: 'NYSE:KO', name: '코카콜라' },
  { symbol: 'NYSE:DIS', name: '디즈니' },
  { symbol: 'NYSE:NKE', name: '나이키' },
]

const SYMBOL = /^(?:KRX:[0-9A-Z]{6}|(?:NASDAQ|NYSE|AMEX):[A-Z][A-Z0-9.]{0,9})$/

export function isSymbol(value: string): boolean {
  return SYMBOL.test(value)
}

export function marketOf(symbol: string): Market {
  return symbol.startsWith('KRX:') ? 'kr' : 'us'
}

export function currencyOf(symbol: string): Currency {
  return marketOf(symbol) === 'kr' ? 'KRW' : 'USD'
}

export function codeOf(symbol: string): string {
  return symbol.slice(symbol.indexOf(':') + 1)
}

export function pathOf(symbol: string): string {
  return `/stocks/${symbol.replace(':', '-')}`
}

/** 주소의 `KRX-005930`을 종목 기호로 바꾼다. 형식이 틀리면 null. */
export function symbolFromPath(id: string): string | null {
  const symbol = id.toUpperCase().replace('-', ':')
  return isSymbol(symbol) ? symbol : null
}
