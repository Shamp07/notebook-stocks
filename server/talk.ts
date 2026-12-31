/** 뉴스의 댓글과 라운지의 글을 지우고 신고하는 일 */
import { type Comment, type CommentEdit, HIDE_AT, readComment } from '../app/notebook/comments.ts'
import { isObject } from '../app/notebook/records.ts'
import type { Book } from './book.ts'

/** 저장하는 글. 누가 신고했는지는 운영자에게만 보낸다. */
export interface StoredComment extends Comment {
  /** 신고한 공책의 번호 */
  reports?: string[]
  /** 운영자가 괜찮다고 본 글. 더 신고해도 가려지지 않는다. */
  isCleared?: true
}

/** 글을 쓰거나 고치려는 사람 */
export interface Actor {
  id: string
  name: string
  isOwner: boolean
  isMuted: boolean
}

export const MUTED = '운영자가 글쓰기를 막아 둔 공책이에요.'
export const TOO_FAST = '조금 천천히 해 주세요.'
const GONE = '이미 지워진 글이에요.'

export function actorOf(id: string, book: Book, ownerId: string | undefined): Actor {
  return { id, name: book.notebook.name, isOwner: id === ownerId, isMuted: book.isMuted }
}

export function readStored(value: unknown): StoredComment[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((one: unknown) => {
    const comment = readComment(one)
    if (!comment || !isObject(one)) return []
    const reports = Array.isArray(one.reports)
      ? one.reports.filter((id) => typeof id === 'string')
      : []
    return {
      ...comment,
      ...(reports.length > 0 && { reports }),
      ...(one.isCleared === true && { isCleared: true as const }),
    }
  })
}

/** 화면에 보낼 모양. 가린 글은 내용을 보내지 않는다. */
export function shownOf({ id, by, name, at, text, reports = [] }: StoredComment): Comment {
  if (reports.length >= HIDE_AT) return { id, by, name: '', at, text: '', isHidden: true }
  return { id, by, name, at, text }
}

export function isEdit(value: unknown): value is CommentEdit {
  return value === 'remove' || value === 'report' || value === 'clear'
}

/** 글 하나를 지우거나 신고한다. 할 수 없으면 까닭을 준다. */
export function editComments(
  comments: StoredComment[],
  target: unknown,
  edit: CommentEdit,
  actor: Actor,
): { comments: StoredComment[]; isReported: boolean } | string {
  const comment = comments.find(({ id }) => id === target)
  if (!comment) return GONE
  const isMine = comment.by === actor.id
  const replace = (next: StoredComment[]) =>
    comments.flatMap((one) => (one === comment ? next : [one]))

  if (edit === 'remove') {
    if (!isMine && !actor.isOwner) return '내가 쓴 글만 지울 수 있어요.'
    return { comments: replace([]), isReported: false }
  }
  if (edit === 'clear') {
    if (!actor.isOwner) return '운영자만 할 수 있어요.'
    const { reports: _reports, ...rest } = comment
    return { comments: replace([{ ...rest, isCleared: true }]), isReported: false }
  }
  if (isMine) return '내가 쓴 글은 신고할 수 없어요.'
  if (actor.isMuted) return MUTED
  if (comment.isCleared) return '운영자가 이미 확인한 글이에요.'
  const reports = comment.reports ?? []
  const next = reports.includes(actor.id) ? reports : [...reports, actor.id]
  return { comments: replace([{ ...comment, reports: next }]), isReported: true }
}

/** 공책을 지울 때, 그 사람이 쓴 글과 한 신고를 모두 뺀다. 바뀐 것이 없으면 null */
export function withoutPerson(comments: StoredComment[], id: string): StoredComment[] | null {
  const isTouched = comments.some(({ by, reports }) => by === id || reports?.includes(id))
  if (!isTouched) return null
  return comments
    .filter(({ by }) => by !== id)
    .map(({ reports = [], ...rest }) => {
      const others = reports.filter((one) => one !== id)
      return { ...rest, ...(others.length > 0 && { reports: others }) }
    })
}
