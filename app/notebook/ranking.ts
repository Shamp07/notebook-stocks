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

interface Ranked {
  notebook: Notebook
  excluded: number[]
  /** 브라우저에만 저장하던 때의 기록이 섞여 확인할 수 없는지 */
  isImported: boolean
  /** 글쓰기를 막은 사람은 이름도 보이지 않게 한다. */
  isMuted: boolean
}

/** 바뀐 공책으로 순위를 다시 매긴다. 지운 공책이거나, 이익도 뺀 거래도 없으면 빠진다. */
export function rerank(ranks: Rank[], id: string, book: Ranked | null): Rank[] {
  const others = ranks.filter((rank) => rank.id !== id)
  if (!book || book.isImported) return others
  const { notebook, excluded, isMuted } = book
  const profit = countedProfit(notebook, excluded)
  const hasExcluded = excluded.length > 0
  if (profit <= 0 && !hasExcluded) return others
  const name = isMuted ? '' : notebook.name
  const own: Rank = { id, name, profit, ...(hasExcluded && { hasExcluded: true }) }
  return [...others, own]
    .toSorted((a, b) => b.profit - a.profit)
    .filter((rank, index) => index < KEEP || rank.hasExcluded)
}

/** 모두에게 보이는 순위 */
export function topRanks(ranks: Rank[]): Rank[] {
  return ranks
    .filter(({ profit }) => profit > 0)
    .slice(0, TOP)
    .map(({ id, name, profit }) => ({ id, name, profit }))
}
