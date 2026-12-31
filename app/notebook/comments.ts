/** 뉴스의 댓글과 라운지의 글. 같은 모양으로 저장하고, 같은 방법으로 지우고 신고한다. */
import { isObject } from './records.ts'

export interface Comment {
  id: string
  /** 쓴 사람의 공책 번호 */
  by: string
  name: string
  at: string
  text: string
  /** 신고가 모여 운영자가 볼 때까지 가린 글. 이름과 내용은 비어 있다. */
  isHidden?: true
}

/** 이미 쓴 글에 할 수 있는 일. clear는 운영자가 신고를 물리는 것 */
export type CommentEdit = 'remove' | 'report' | 'clear'

/** 서로 다른 사람이 이만큼 신고하면 가린다. */
export const HIDE_AT = 3

/** 앞뒤 빈칸과 지나치게 많은 빈 줄을 지운다. */
export function tidyText(text: string, max: number): string {
  return text
    .trim()
    .replace(/\n{3,}/g, '\n\n')
    .slice(0, max)
}

export function readComment(value: unknown): Comment | null {
  if (!isObject(value)) return null
  const { id, by, name, at, text, isHidden } = value
  if (
    typeof id !== 'string' ||
    typeof by !== 'string' ||
    typeof name !== 'string' ||
    typeof at !== 'string' ||
    typeof text !== 'string'
  ) {
    return null
  }
  return { id, by, name, at, text, ...(isHidden === true && { isHidden }) }
}

export function readComments(value: unknown): Comment[] {
  return Array.isArray(value) ? value.flatMap((one: unknown) => readComment(one) ?? []) : []
}

/** 신고가 들어온 글. 운영자에게만 보낸다. */
export interface Reported {
  place: 'news' | 'lounge'
  /** 어느 뉴스에 달린 댓글인지. 라운지의 글이면 빈 글 */
  news: string
  comment: Comment
  /** 신고한 공책의 번호. 일부러 여럿이 가리려는 것인지 볼 수 있다. */
  reporters: string[]
}

export function readReported(value: unknown): Reported[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((one: unknown) => {
    if (!isObject(one)) return []
    const { place, news, reporters } = one
    const comment = readComment(one.comment)
    if ((place !== 'news' && place !== 'lounge') || typeof news !== 'string') return []
    if (!comment || !Array.isArray(reporters)) return []
    return [{ place, news, comment, reporters: reporters.filter((id) => typeof id === 'string') }]
  })
}
