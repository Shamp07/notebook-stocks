import { isObject, type Notebook, profitOf } from './records.ts'

export const TOP = 5
/** 순위에서 빠지는 사람이 생겨도 다섯 명을 채울 수 있도록 넉넉히 남겨 둔다. */
const KEEP = 200

export interface Rank {
  id: string
  name: string
  /** 판 거래로 번 돈을 처음 돈으로 나눈 값 */
  ratio: number
}

/** 모양이 맞는 것만 읽는다. */
export function readRanks(value: unknown): Rank[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((rank: unknown) =>
    isObject(rank) &&
    typeof rank.id === 'string' &&
    typeof rank.name === 'string' &&
    typeof rank.ratio === 'number'
      ? [{ id: rank.id, name: rank.name, ratio: rank.ratio }]
      : [],
  )
}

/** 바뀐 공책으로 순위를 다시 매긴다. 이익이 없거나 `isCounted`가 아니면 빠진다. */
export function rerank(ranks: Rank[], id: string, notebook: Notebook, isCounted: boolean): Rank[] {
  const ratio = profitOf(notebook) / notebook.start
  const others = ranks.filter((rank) => rank.id !== id)
  if (!isCounted || ratio <= 0) return others
  return [...others, { id, name: notebook.name, ratio }]
    .toSorted((a, b) => b.ratio - a.ratio)
    .slice(0, KEEP)
}
