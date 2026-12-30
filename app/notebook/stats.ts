import type { Closing } from './records.ts'

export interface Group {
  label: string
  count: number
  wins: number
  /** 수익률의 평균. 원과 달러를 함께 비교하려고 금액 대신 비율을 쓴다. */
  average: number
}

const weekdays = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일']

function hourLabel(at: string): string {
  const hour = Number(at.slice(11, 13))
  if (hour < 6) return '새벽 (0~6시)'
  if (hour < 12) return '오전 (6~12시)'
  if (hour < 18) return '오후 (12~18시)'
  return '저녁 (18~24시)'
}

function summarize(label: string, closings: Closing[]): Group {
  const ratios = closings.map(({ profit, cost }) => (cost > 0 ? profit / cost : 0))
  return {
    label,
    count: closings.length,
    wins: closings.filter(({ profit }) => profit > 0).length,
    average: ratios.reduce((sum, ratio) => sum + ratio, 0) / Math.max(1, ratios.length),
  }
}

function groupBy(closings: Closing[], labelOf: (closing: Closing) => string): Group[] {
  const groups = new Map<string, Closing[]>()
  for (const closing of closings) {
    const label = labelOf(closing)
    groups.set(label, [...(groups.get(label) ?? []), closing])
  }
  return [...groups]
    .map(([label, items]) => summarize(label, items))
    .toSorted((a, b) => b.average - a.average)
}

function daysBetween(from: string, to: string): number {
  return (Date.parse(to) - Date.parse(from)) / 86_400_000
}

export interface Review {
  total: Group
  averageDays: number
  byReason: Group[]
  byWeekday: Group[]
  byHour: Group[]
}

/** 끝난 거래(산 뒤에 판 것)로 매매 습관을 돌아본다. */
export function review(closings: Closing[]): Review {
  const days = closings.map(({ buy, sell }) => daysBetween(buy.at, sell.at))
  return {
    total: summarize('전체', closings),
    averageDays: days.reduce((sum, value) => sum + value, 0) / Math.max(1, days.length),
    byReason: groupBy(closings, ({ buy }) => buy.reason || '이유를 안 적음'),
    byWeekday: groupBy(closings, ({ buy }) => weekdays[new Date(buy.at).getDay()] ?? ''),
    byHour: groupBy(closings, ({ buy }) => hourLabel(buy.at)),
  }
}
