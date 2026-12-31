import { isObject } from '../app/notebook/records.ts'
import { update } from './book.ts'
import type { Store } from './store.ts'

/** 신고된 글이 있는 곳. 글은 베끼지 않아, 쓴 사람이 지우면 어디에도 남지 않는다. */
export interface Place {
  place: 'news' | 'lounge'
  /** 어느 뉴스의 댓글인지. 라운지의 글이면 빈 글 */
  news: string
  comment: string
}

interface Desk {
  reported: Place[]
  /** 글쓰기를 막은 공책의 번호 */
  muted: string[]
}

const DESK = 'reports'
/** 이보다 밀리면 오래된 신고부터 잊는다. 가려진 글은 그대로 가려져 있다. */
const REPORTED_MAX = 200
const MUTED_MAX = 500

function isPlace(value: unknown): value is Place & Record<string, unknown> {
  return (
    isObject(value) &&
    (value.place === 'news' || value.place === 'lounge') &&
    typeof value.news === 'string' &&
    typeof value.comment === 'string'
  )
}

function readDesk(body: string | null): Desk {
  const value: unknown = JSON.parse(body ?? 'null')
  if (!isObject(value)) return { reported: [], muted: [] }
  return {
    reported: Array.isArray(value.reported)
      ? value.reported.filter(isPlace).map(({ place, news, comment }) => ({ place, news, comment }))
      : [],
    muted: Array.isArray(value.muted) ? value.muted.filter((id) => typeof id === 'string') : [],
  }
}

const isSame = (a: Place, b: Place): boolean =>
  a.place === b.place && a.news === b.news && a.comment === b.comment

/** 운영자가 볼 신고 목록과, 글쓰기를 막은 공책의 목록 */
export function createReports(store: Store) {
  const edit = async (change: (desk: Desk) => Desk): Promise<void> => {
    const done = await update(store, DESK, (body) => {
      const desk = readDesk(body)
      const next = JSON.stringify(change(desk))
      return [next === JSON.stringify(desk) ? null : next, null]
    })
    if (!done) throw new Error('신고 목록을 고치지 못했습니다.')
  }

  return {
    read: async (): Promise<Desk> => readDesk((await store.get(DESK))?.body ?? null),
    add: (place: Place) =>
      edit(({ reported, muted }) => ({
        reported: reported.some((one) => isSame(one, place))
          ? reported
          : [...reported, place].slice(-REPORTED_MAX),
        muted,
      })),
    drop: (places: Place[]) =>
      edit(({ reported, muted }) => ({
        reported: reported.filter((one) => !places.some((place) => isSame(one, place))),
        muted,
      })),
    mute: (id: string, isMuted: boolean) =>
      edit(({ reported, muted }) => {
        const others = muted.filter((one) => one !== id)
        return { reported, muted: isMuted ? [...others, id].slice(-MUTED_MAX) : others }
      }),
  }
}

export type Reports = ReturnType<typeof createReports>
