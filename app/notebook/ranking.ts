import { countedProfit } from './check.ts'
import { isObject, type Notebook } from './records.ts'

export const TOP = 5
/** 순위에서 빠지는 사람이 생겨도 다섯 명을 채울 수 있도록 넉넉히 남겨 둔다. */
const KEEP = 200

export interface Rank {
  id: string
  name: string
  /** 판 거래로 번 원. 모두 같은 돈으로 시작한다. */
  profit: number
  /** 운영자가 뺀 거래가 있는지. 다시 넣을 수 있도록 이익이 없어도 남겨 둔다. */
  hasExcluded?: true
}

/** 모양이 맞는 것만 읽는다. */
export function readRanks(value: unknown): Rank[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((rank: unknown) =>
    isObject(rank) &&
    typeof rank.id === 'string' &&
    typeof rank.name === 'string' &&
    typeof rank.profit === 'number'
      ? [
          {
            id: rank.id,
            name: rank.name,
            profit: rank.profit,
            ...(rank.hasExcluded === true && { hasExcluded: true as const }),
          },
        ]
      : [],
  )
}

/** 바뀐 공책으로 순위를 다시 매긴다. `isCounted`가 아니거나, 이익도 뺀 거래도 없으면 빠진다. */
export function rerank(
  ranks: Rank[],
  id: string,
  { notebook, excluded }: { notebook: Notebook; excluded: number[] },
  isCounted: boolean,
): Rank[] {
  const profit = countedProfit(notebook, excluded)
  const hasExcluded = excluded.length > 0
  const others = ranks.filter((rank) => rank.id !== id)
  if (!isCounted || (profit <= 0 && !hasExcluded)) return others
  const sorted = [
    ...others,
    { id, name: notebook.name, profit, ...(hasExcluded && { hasExcluded: true as const }) },
  ].toSorted((a, b) => b.profit - a.profit)
  return sorted.filter((rank, index) => index < KEEP || rank.hasExcluded)
}

/** 모두에게 보이는 순위 */
export function topRanks(ranks: Rank[]): Rank[] {
  return ranks
    .filter(({ profit }) => profit > 0)
    .slice(0, TOP)
    .map(({ id, name, profit }) => ({ id, name, profit }))
}
