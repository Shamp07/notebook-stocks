import { useSyncExternalStore } from 'react'

import { createStored } from '../lib/createStored.ts'
import { isObject } from './records.ts'

/** 따라 하기의 차례. 이 순서대로 번호가 붙는다. */
export const guideSteps = [
  'stock',
  'chart',
  'price',
  'amount',
  'reason',
  'write',
  'gain',
  'since',
  'holding',
  'code',
] as const

export type GuideStep = (typeof guideSteps)[number]

/** 매매 쪽지가 있는 쪽에서 '다음'과 '이전'으로 오가는 차례 */
export const slipSteps = ['chart', 'price', 'amount', 'reason', 'write'] as const

export type SlipStep = (typeof slipSteps)[number]

/** 내 주식에서 오가는 차례. 수익률 그래프가 없는 국내 주식만 가졌으면 마지막 것만 보여 준다. */
export const lookSteps = ['gain', 'since', 'holding'] as const

export type LookStep = (typeof lookSteps)[number]

/** 미국 주식을 다루지 않으면 수익률 그래프의 차례를 뺀 전체 차례 */
export function stepsFor(hasChart: boolean): GuideStep[] {
  return guideSteps.filter((step) => hasChart || (step !== 'gain' && step !== 'since'))
}

/** 화면에 보여 줄 것. 'offer'는 따라 해 볼지 묻고, 'written'은 방금 적은 거래를 짚는다. */
export type GuideView = GuideStep | 'offer' | 'written'

export interface Guide {
  /** 아직 묻지 않았는지, 따라 하는 중인지, 마쳤거나 그만뒀는지 */
  status: 'new' | 'on' | 'off'
  /** 시작할 때 적혀 있던 거래 수. 이보다 많아지면 거래를 적은 것이다. 적지 않고 넘어가면 -1 */
  count: number
}

export function parseGuide(text: string | null): Guide | null {
  try {
    const value: unknown = JSON.parse(text ?? 'null')
    if (!isObject(value) || typeof value.count !== 'number') return null
    const { status, count } = value
    return status === 'new' || status === 'on' || status === 'off' ? { status, count } : null
  } catch {
    return null
  }
}

const stored = createStored<Guide>({
  key: 'notebook-stocks-guide',
  parse: parseGuide,
  create: () => ({ status: 'new', count: 0 }),
  // 빌드할 때 만드는 HTML에는 쪽지를 넣지 않는다.
  initial: { status: 'off', count: 0 },
})

export const useGuide = stored.useStored

export function startGuide(count: number): void {
  stored.update(() => ({ status: 'on', count }))
}

/** 표지에서 공책을 처음 편 사람만 바로 따라 하기를 시작한다. */
export function startGuideIfNew(count: number): void {
  if (count === 0 && stored.read().status === 'new') startGuide(count)
}

/** 거래를 적지 않고 다음으로 넘어간다. */
export function skipWriting(): void {
  startGuide(-1)
}

export function endGuide(): void {
  stored.update((guide) => ({ ...guide, status: 'off' }))
}

interface Place {
  guide: Guide
  pathname: string
  /** 지금 적혀 있는 거래 수 */
  count: number
  slipStep: SlipStep
  lookStep: LookStep
  /** 수익률 그래프에 나오는 미국 주식을 가졌는지 */
  hasChart: boolean
}

/** 지금 보여 줄 것. null이면 아무것도 보여 주지 않는다. */
export function stepOf(place: Place): GuideView | null {
  const { guide, pathname, count, slipStep, lookStep, hasChart } = place
  if (guide.status === 'off') return null
  if (guide.status === 'new') {
    // 설정에는 쓰던 공책을 열러 온 사람도 있어 묻지 않는다.
    return count === 0 && pathname !== '/settings' ? 'offer' : null
  }
  if (count > guide.count) {
    if (pathname === '/settings') return 'code'
    if (pathname !== '/portfolio') return 'written'
    return hasChart ? lookStep : 'holding'
  }
  return pathname.startsWith('/stocks/') ? slipStep : 'stock'
}

/** 매매 쪽지에서 아직 채우지 않은 첫 칸. 모두 채웠으면 'write' */
let missing: SlipStep = 'price'
const listeners = new Set<() => void>()

/** 매매 쪽지가 어디까지 채웠는지 알린다. */
export function reportMissing(step: SlipStep): void {
  missing = step
  listeners.forEach((listener) => {
    listener()
  })
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useMissing(): SlipStep {
  return useSyncExternalStore(
    subscribe,
    () => missing,
    () => 'price',
  )
}

/** 지금 칸을 채워 다음으로 넘어가도 되는지 */
export function canPass(step: SlipStep, first: SlipStep): boolean {
  return slipSteps.indexOf(step) < slipSteps.indexOf(first)
}
