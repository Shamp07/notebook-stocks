/** 라운지. 누구나 짧은 글을 남기는 곳 */
import { type Comment, type CommentEdit, readComments } from './comments.ts'
import { isObject } from './records.ts'

export const POST_MAX = 300

export interface LoungePage {
  /** 오래된 것부터 */
  posts: Comment[]
  /** 이어서 볼 더 오래된 쪽의 번호. 없으면 null */
  older: number | null
}

export type LoungeAction = { type: 'post'; text: string } | { type: CommentEdit; post: string }

export function readLoungePage(value: unknown): LoungePage {
  if (!isObject(value)) return { posts: [], older: null }
  return {
    posts: readComments(value.posts),
    older: typeof value.older === 'number' ? value.older : null,
  }
}

/**
 * 받은 글을 하나로 모아 새것부터 늘어놓는다. 같은 글은 뒤에 준 것을 쓴다.
 * 서버는 몇 초 동안 같은 답을 돌려 쓰므로, 방금 내가 쓰거나 지운 것이 아직 옮겨지지 않았을 수 있다.
 */
export function gatherPosts(lists: Comment[][], removed: ReadonlySet<string>): Comment[] {
  const posts = new Map(lists.flat().map((post) => [post.id, post]))
  return [...posts.values()]
    .filter(({ id }) => !removed.has(id))
    .toSorted((a, b) => (a.at === b.at ? (a.id < b.id ? 1 : -1) : a.at < b.at ? 1 : -1))
}

const pageOf = ({ id }: Comment): number => Number(id.split('-')[0])

/**
 * 새로 읽은 앞쪽을 지금까지 읽은 글에 맞춘다.
 * 앞쪽에 드는 글은 새것으로 바꿔, 그새 지워진 글도 함께 사라진다.
 */
export function withFront(posts: Comment[], front: LoungePage): Comment[] {
  const first = front.older === null ? 0 : front.older + 1
  return [...posts.filter((post) => pageOf(post) < first), ...front.posts]
}
