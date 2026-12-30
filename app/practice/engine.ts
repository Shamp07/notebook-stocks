/**
 * 모의투자 규칙. 가격은 공책마다 다른 seed로 정해지고, 하루 단위로만 움직인다.
 * 보유 주식과 현금은 저장하지 않고 거래 기록에서 매번 계산한다.
 */

export const INITIAL_CASH = 10_000_000
/** 첫날 이전에 미리 만들어 두는 가격 기록의 길이 */
export const HISTORY_DAYS = 60
export const MEMO_MAX = 200
export const NAME_MAX = 12

export interface Stock {
  id: string
  name: string
  sector: string
  about: string
  basePrice: number
  /** 하루 변동 폭. 0.02면 보통 하루 2% 안팎으로 움직인다. */
  volatility: number
  goodNews: string
  badNews: string
}

export const stocks: Stock[] = [
  {
    id: 'tteokbokki',
    name: '떡볶이홀딩스',
    sector: '식품',
    about: '학교 앞 분식집을 전국에 거느린 회사. 방학이면 매출이 줄어든다.',
    basePrice: 12_400,
    volatility: 0.018,
    goodNews: '컵떡볶이가 전국 매점에 들어갔다',
    badNews: '고춧가루 값이 크게 올랐다',
  },
  {
    id: 'eraser',
    name: '지우개바이오',
    sector: '바이오',
    about: '실수를 지워 주는 약을 연구한다. 아직 매출은 없고 꿈은 크다.',
    basePrice: 38_500,
    volatility: 0.046,
    goodNews: '신약이 두 번째 시험을 통과했다',
    badNews: '임상 결과 발표를 다음 학기로 미뤘다',
  },
  {
    id: 'bookmat',
    name: '책받침반도체',
    sector: '반도체',
    about: '얇고 빳빳한 웨이퍼를 만든다. 주문이 몰릴 때와 끊길 때의 차이가 크다.',
    basePrice: 71_300,
    volatility: 0.026,
    goodNews: '해외 공장에서 큰 주문을 받았다',
    badNews: '창고에 재고가 쌓이고 있다',
  },
  {
    id: 'pencilcase',
    name: '자석필통전자',
    sector: '전자',
    about: '버튼을 누르면 열리는 필통으로 유명하다. 새 버튼이 해마다 하나씩 늘어난다.',
    basePrice: 54_800,
    volatility: 0.021,
    goodNews: '버튼 열두 개짜리 신제품이 매진됐다',
    badNews: '필통이 저절로 열리는 문제로 리콜한다',
  },
  {
    id: 'stationery',
    name: '문방구유통',
    sector: '유통',
    about: '준비물이라면 다 판다. 새 학기에 일 년 장사를 한다.',
    basePrice: 8_950,
    volatility: 0.015,
    goodNews: '새 학기 준비물 예약이 작년의 두 배다',
    badNews: '학교에서 준비물을 나눠 주기 시작했다',
  },
  {
    id: 'vacation',
    name: '방학항공',
    sector: '항공',
    about: '방학에만 비행기를 띄운다. 기름값과 날씨에 예민하다.',
    basePrice: 23_600,
    volatility: 0.032,
    goodNews: '여름방학 항공권이 하루 만에 다 팔렸다',
    badNews: '태풍으로 사흘 동안 비행기가 멈췄다',
  },
  {
    id: 'lunch',
    name: '급식푸드',
    sector: '식품',
    about: '전국 급식실에 음식을 댄다. 화려하지 않지만 꾸준하다.',
    basePrice: 31_200,
    volatility: 0.011,
    goodNews: '급식 단가가 올랐다',
    badNews: '수요일 특식 계약을 놓쳤다',
  },
  {
    id: 'slippers',
    name: '실내화모빌리티',
    sector: '자동차',
    about: '바퀴 달린 실내화를 개발한다. 복도에서 뛰면 안 된다는 규정과 싸우는 중.',
    basePrice: 186_000,
    volatility: 0.038,
    goodNews: '복도 자율주행 허가를 받았다',
    badNews: '복도에서 뛰지 말라는 규정이 강화됐다',
  },
  {
    id: 'gymsuit',
    name: '체육복어패럴',
    sector: '의류',
    about: '무릎이 나오지 않는 체육복을 만든다. 유행을 타지 않는 것이 장점이자 단점.',
    basePrice: 15_750,
    volatility: 0.017,
    goodNews: '체육복이 거리 패션으로 유행한다',
    badNews: '무릎이 나온다는 후기가 퍼졌다',
  },
  {
    id: 'piggybank',
    name: '돼지저금통은행',
    sector: '금융',
    about: '동전을 가장 많이 가진 은행. 배당이 후하다는 소문이 있다.',
    basePrice: 46_100,
    volatility: 0.012,
    goodNews: '세뱃돈 예금이 사상 최대로 늘었다',
    badNews: '저금통을 깨는 손님이 늘고 있다',
  },
]

export type Side = 'buy' | 'sell'

export interface Trade {
  id: number
  day: number
  stockId: string
  side: Side
  quantity: number
  price: number
  memo: string
}

export interface Notebook {
  version: 1
  seed: number
  name: string
  day: number
  trades: Trade[]
}

export interface News {
  stock: Stock
  good: boolean
  text: string
}

export interface Holding {
  stock: Stock
  quantity: number
  /** 산 금액의 합. 일부를 팔면 평균 단가만큼 줄어든다. */
  cost: number
}

export function createNotebook(seed: number): Notebook {
  return { version: 1, seed, name: '', day: 1, trades: [] }
}

export function findStock(id: string | undefined): Stock | undefined {
  return stocks.find((stock) => stock.id === id)
}

function hash(text: string): number {
  let value = 2166136261
  for (let i = 0; i < text.length; i += 1) {
    value = Math.imul(value ^ text.charCodeAt(i), 16777619)
  }
  return value >>> 0
}

function createRandom(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 한국거래소 호가 단위 */
function tickSize(price: number): number {
  if (price < 2_000) return 1
  if (price < 5_000) return 5
  if (price < 20_000) return 10
  if (price < 50_000) return 50
  if (price < 200_000) return 100
  if (price < 500_000) return 500
  return 1_000
}

function roundToTick(price: number): number {
  const tick = tickSize(price)
  return Math.max(100, Math.round(price / tick) * tick)
}

interface Simulation {
  random: () => number
  prices: number[]
  events: (boolean | null)[]
  /** 소식의 여운. 다음 날 가격에도 조금 남는다. */
  momentum: number
}

const simulations = new Map<string, Simulation>()

function simulate(seed: number, stock: Stock, length: number): Simulation {
  const key = `${String(seed)}:${stock.id}`
  let sim = simulations.get(key)
  if (!sim) {
    sim = {
      random: createRandom(hash(key)),
      prices: [stock.basePrice],
      events: [null],
      momentum: 0,
    }
    simulations.set(key, sim)
  }

  while (sim.prices.length < length) {
    const { random } = sim
    const previous = sim.prices[sim.prices.length - 1] ?? stock.basePrice
    const normal = Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random())
    const hasEvent = random() < 0.07
    const isGood = random() < 0.52
    const size = 0.03 + random() * 0.07
    const shock = hasEvent ? (isGood ? size : -size) : 0
    const pull = -0.006 * Math.log(previous / stock.basePrice)
    const change = 0.0006 + pull + sim.momentum + shock + normal * stock.volatility

    sim.prices.push(roundToTick(previous * (1 + Math.min(0.29, Math.max(-0.29, change)))))
    sim.events.push(hasEvent ? isGood : null)
    sim.momentum = shock * 0.3
  }
  return sim
}

/** 첫날 이전 기록부터 `day`일째까지의 가격. 마지막 값이 그날의 가격이다. */
export function pricesUntil(seed: number, stock: Stock, day: number): number[] {
  const length = HISTORY_DAYS + day
  return simulate(seed, stock, length).prices.slice(0, length)
}

export function priceOn(seed: number, stock: Stock, day: number): number {
  const index = HISTORY_DAYS + day - 1
  return simulate(seed, stock, index + 1).prices[index] ?? stock.basePrice
}

export function changeOn(seed: number, stock: Stock, day: number): number {
  return priceOn(seed, stock, day) / priceOn(seed, stock, day - 1) - 1
}

export function newsOn(seed: number, day: number): News[] {
  const index = HISTORY_DAYS + day - 1
  return stocks.flatMap((stock) => {
    const good = simulate(seed, stock, index + 1).events[index] ?? null
    return good === null ? [] : [{ stock, good, text: good ? stock.goodNews : stock.badNews }]
  })
}

interface Ledger {
  cash: number
  holdings: Holding[]
  /** 판 거래의 id별 손익 */
  realized: Map<number, number>
}

export function readLedger(trades: Trade[]): Ledger {
  let cash = INITIAL_CASH
  const held = new Map<string, Holding>()
  const realized = new Map<number, number>()

  for (const trade of trades) {
    const stock = findStock(trade.stockId)
    if (!stock) continue
    const amount = trade.price * trade.quantity
    const holding = held.get(stock.id) ?? { stock, quantity: 0, cost: 0 }

    if (trade.side === 'buy') {
      cash -= amount
      held.set(stock.id, {
        stock,
        quantity: holding.quantity + trade.quantity,
        cost: holding.cost + amount,
      })
    } else {
      const soldCost = (holding.cost / holding.quantity) * trade.quantity
      cash += amount
      realized.set(trade.id, amount - soldCost)
      held.set(stock.id, {
        stock,
        quantity: holding.quantity - trade.quantity,
        cost: holding.cost - soldCost,
      })
    }
  }
  return { cash, holdings: [...held.values()].filter((item) => item.quantity > 0), realized }
}

export function totalAssets(notebook: Notebook, day = notebook.day): number {
  const { cash, holdings } = readLedger(notebook.trades.filter((trade) => trade.day <= day))
  return holdings.reduce(
    (sum, item) => sum + item.quantity * priceOn(notebook.seed, item.stock, day),
    cash,
  )
}

export function maxQuantity(notebook: Notebook, stock: Stock, side: Side): number {
  const { cash, holdings } = readLedger(notebook.trades)
  return side === 'buy'
    ? Math.floor(cash / priceOn(notebook.seed, stock, notebook.day))
    : (holdings.find((item) => item.stock.id === stock.id)?.quantity ?? 0)
}

/** 주문할 수 없는 수량이면 공책을 그대로 돌려준다. */
export function placeOrder(
  notebook: Notebook,
  stock: Stock,
  side: Side,
  quantity: number,
  memo: string,
): Notebook {
  if (!Number.isInteger(quantity) || quantity < 1) return notebook
  if (quantity > maxQuantity(notebook, stock, side)) return notebook

  const trade: Trade = {
    id: notebook.trades.length + 1,
    day: notebook.day,
    stockId: stock.id,
    side,
    quantity,
    price: priceOn(notebook.seed, stock, notebook.day),
    memo: memo.trim().slice(0, MEMO_MAX),
  }
  return { ...notebook, trades: [...notebook.trades, trade] }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1
}

function isTrade(value: unknown): value is Trade {
  return (
    isRecord(value) &&
    isCount(value.id) &&
    isCount(value.day) &&
    isCount(value.quantity) &&
    isCount(value.price) &&
    typeof value.stockId === 'string' &&
    (value.side === 'buy' || value.side === 'sell') &&
    typeof value.memo === 'string'
  )
}

/** 저장된 글을 공책으로 읽는다. 읽을 수 없으면 null. */
export function parseNotebook(text: string | null): Notebook | null {
  if (text === null) return null
  try {
    const value: unknown = JSON.parse(text)
    if (
      isRecord(value) &&
      value.version === 1 &&
      typeof value.seed === 'number' &&
      typeof value.name === 'string' &&
      isCount(value.day) &&
      Array.isArray(value.trades) &&
      value.trades.every(isTrade)
    ) {
      const { seed, name, day, trades } = value
      return { version: 1, seed, name, day, trades }
    }
  } catch {
    // 깨진 기록은 없는 것으로 본다.
  }
  return null
}
