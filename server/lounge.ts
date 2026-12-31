import { koreanTime } from '../app/lib/clock.ts'
import { type Comment, tidyText } from '../app/notebook/comments.ts'
import { type LoungePage, POST_MAX } from '../app/notebook/lounge.ts'
import { isObject } from '../app/notebook/records.ts'
import {
  type Context,
  CROWDED,
  fail,
  NO_CODE,
  open,
  pick,
  readJson,
  reply,
  replyToAll,
  update,
  WRONG,
} from './book.ts'
import { MINUTE } from './limit.ts'
import type { Reports } from './reports.ts'
import {
  type Actor,
  actorOf,
  editComments,
  isEdit,
  MUTED,
  readStored,
  shownOf,
  type StoredComment,
  TOO_FAST,
  withoutPerson,
} from './talk.ts'

/**
 * 글을 서른 개씩 한 쪽에 적고, 쪽 백 개를 돌려 쓴다. 한 바퀴를 돌면 가장 오래된 쪽 위에 새로 적는다.
 * 아무리 많이 적어도 저장하는 양이 늘지 않고, 오래된 글은 저절로 지워진다.
 */
const PAGE = 30
export const SLOTS = 100
/** 처음 보여 줄 때 이보다 적으면 앞쪽까지 함께 보여 준다. */
const FIRST = 20
/** 한 사람이 하루에 쓸 수 있는 글 */
export const DAY_POSTS = 20

const POINTER = 'lounge'
const slotKey = (page: number): string => `lounge#${String(page % SLOTS)}`

/** 지금 적고 있는 쪽의 번호 */
function pageIn(body: string | null): number {
  const value: unknown = JSON.parse(body ?? 'null')
  return isObject(value) && typeof value.page === 'number' ? value.page : 0
}

/** 그 칸에 다른 쪽이 적혀 있으면 빈 쪽으로 본다. */
function postsIn(body: string | null, page: number): StoredComment[] {
  const value: unknown = JSON.parse(body ?? 'null')
  return isObject(value) && value.page === page ? readStored(value.posts) : []
}

/** 글의 id는 `쪽-아무 글자`라, 어느 쪽에 있는지 바로 안다. */
function pageOf(post: unknown): number | null {
  const [, page] = typeof post === 'string' ? (/^(\d{1,9})-/.exec(post) ?? []) : []
  return page === undefined ? null : Number(page)
}

/** 아직 다른 쪽으로 덮어쓰지 않은 가장 오래된 쪽 */
const oldestOf = (last: number): number => Math.max(0, last - SLOTS + 1)

export function createLounge({ store, now, ownerId, isBusy }: Context, reports: Reports) {
  const current = async () => pageIn((await store.get(POINTER))?.body ?? null)
  const postsOf = async (page: number) =>
    postsIn((await store.get(slotKey(page)))?.body ?? null, page)
  async function list(before: number | null): Promise<Response> {
    const last = await current()
    const oldest = oldestOf(last)
    let page = before === null ? last : Math.min(before, last)
    let posts: StoredComment[] = []
    // 지운 글이 많은 쪽은 이어서 읽는다.
    for (let count = 0; count < 5 && page >= oldest && posts.length < FIRST; count += 1) {
      posts = [...(await postsOf(page)), ...posts]
      page -= 1
    }
    const answer: LoungePage = { posts: posts.map(shownOf), older: page >= oldest ? page : null }
    return replyToAll(answer, 10)
  }

  async function write(actor: Actor, value: string): Promise<Response> {
    const text = tidyText(value, POST_MAX)
    if (!text) return fail(409, '글을 적어 주세요.')
    if (actor.isMuted) return fail(409, MUTED)
    const at = koreanTime(now())
    const isMineToday = (post: Comment) =>
      post.by === actor.id && post.at.slice(0, 10) === at.slice(0, 10)

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const page = await current()
      const before = page > 0 ? (await postsOf(page - 1)).filter(isMineToday).length : 0
      const done = await update<Comment | 'full' | 'many'>(store, slotKey(page), (body) => {
        const posts = postsIn(body, page)
        if (posts.length >= PAGE) return [null, 'full']
        if (before + posts.filter(isMineToday).length >= DAY_POSTS) return [null, 'many']
        const { id: by, name } = actor
        const post: Comment = { id: `${String(page)}-${pick(6)}`, by, name, at, text }
        return [JSON.stringify({ page, posts: [...posts, post] }), post]
      })
      if (!done) return fail(503, CROWDED)
      const { result } = done
      if (result === 'many') {
        return fail(429, `하루에 ${String(DAY_POSTS)}개까지 쓸 수 있어요. 내일 또 만나요.`)
      }
      if (result !== 'full') return reply({ posts: [result], older: null } satisfies LoungePage)
      // 쪽이 찼으면 넘긴다. 여럿이 함께 넘겨도 한 쪽만 넘어간다.
      await update(store, POINTER, (body) => [
        pageIn(body) === page ? JSON.stringify({ page: page + 1 }) : null,
        null,
      ])
    }
    return fail(503, CROWDED)
  }

  async function edit(actor: Actor, action: Record<string, unknown>): Promise<Response> {
    const { type, post } = action
    const page = pageOf(post)
    if (!isEdit(type) || page === null) return fail(400, WRONG)
    const done = await update<ReturnType<typeof editComments>>(store, slotKey(page), (body) => {
      const edited = editComments(postsIn(body, page), post, type, actor)
      if (typeof edited === 'string') return [null, edited]
      const next = JSON.stringify({ page, posts: edited.comments })
      return [next === body ? null : next, edited]
    })
    if (!done) return fail(503, CROWDED)
    const { result } = done
    if (typeof result === 'string') return fail(409, result)
    if (result.isReported) await reports.add({ place: 'lounge', news: '', comment: String(post) })
    // 고친 글을 준다. 지웠으면 비어 있다.
    const posts = result.comments.filter(({ id }) => id === post).map(shownOf)
    return reply({ posts, older: null } satisfies LoungePage)
  }

  async function lounge(request: Request): Promise<Response> {
    if (request.method !== 'PATCH') {
      const before = new URL(request.url, 'http://localhost').searchParams.get('before')
      return list(before !== null && /^\d{1,9}$/.test(before) ? Number(before) : null)
    }
    const opened = await open(store, request)
    if (!opened) return fail(401, NO_CODE)
    const action = await readJson(request)
    if (!isObject(action)) return fail(400, WRONG)
    const isPost = action.type === 'post' && typeof action.text === 'string'
    if (isBusy(`${isPost ? 'post' : 'talk'} ${opened.id}`, isPost ? 5 : 20, MINUTE)) {
      return fail(429, TOO_FAST)
    }
    const actor = actorOf(opened.id, opened.book, ownerId)
    return isPost ? write(actor, String(action.text)) : edit(actor, action)
  }

  return {
    lounge,
    /** 신고된 글이 있는 쪽의 글을 모두 준다. 가린 글도 그대로 준다. */
    postsNear: async (post: string): Promise<StoredComment[]> => {
      const page = pageOf(post)
      return page === null ? [] : postsOf(page)
    },
    /** 공책을 지울 때 그 사람의 글과 신고를 모두 뺀다. */
    async erase(id: string): Promise<void> {
      const last = await current()
      const pages = Array.from({ length: last - oldestOf(last) + 1 }, (_, index) => last - index)
      while (pages.length > 0) {
        await Promise.all(
          pages.splice(0, 10).map((page) =>
            update(store, slotKey(page), (body) => {
              const posts = withoutPerson(postsIn(body, page), id)
              return [posts && JSON.stringify({ page, posts }), null]
            }),
          ),
        )
      }
    },
  }
}

export type Lounge = ReturnType<typeof createLounge>
