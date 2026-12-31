import { type Rank, readRanks, rerank, topRanks } from '../app/notebook/ranking.ts'
import { type Book, replyToAll, update } from './book.ts'
import type { Store } from './store.ts'

const RANKING = 'ranking'
const ranksOf = (body: string | null): Rank[] => readRanks(JSON.parse(body ?? '[]'))

export function createRanking(store: Store) {
  const read = async (): Promise<Rank[]> => ranksOf((await store.get(RANKING))?.body ?? null)

  return {
    read,
    /** 바뀐 공책을 순위에 옮긴다. 지운 공책이면 null */
    async publish(id: string, book: Book | null): Promise<void> {
      const done = await update(store, RANKING, (body) => {
        const ranks = ranksOf(body)
        const next = JSON.stringify(rerank(ranks, id, book))
        return [next === JSON.stringify(ranks) ? null : next, null]
      })
      if (!done) throw new Error('순위를 고치지 못했습니다. 동시에 바뀐 공책이 많습니다.')
    },
    ranking: async (): Promise<Response> => replyToAll(topRanks(await read()), 10),
  }
}

export type Ranking = ReturnType<typeof createRanking>
