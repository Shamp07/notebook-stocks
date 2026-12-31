import { useRef, useState } from 'react'

import { formatAgo } from '../lib/format'
import { type Comment, type CommentEdit, HIDE_AT } from './comments'
import { useAccount, useMyId } from './store'
import { useNow } from './useNow'

interface Props {
  comment: Comment
  /** 지우거나 신고한다. 하지 못했으면 까닭을 준다. */
  onEdit: (edit: CommentEdit) => Promise<string>
}

/** 뉴스의 댓글이나 라운지의 글 하나. 내 글은 지우고, 남의 글은 신고한다. */
export function CommentLine({ comment, onEdit }: Props) {
  const { by, name, at, text, isHidden } = comment
  const myId = useMyId()
  const { isOwner } = useAccount()
  const now = useNow()
  const isMine = by === myId
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [isBusy, setIsBusy] = useState(false)
  const [isReported, setIsReported] = useState(false)
  const [problem, setProblem] = useState('')

  const edit = async (kind: CommentEdit) => {
    dialogRef.current?.close()
    setIsBusy(true)
    const failure = await onEdit(kind)
    setProblem(failure)
    if (kind === 'report' && !failure) setIsReported(true)
    setIsBusy(false)
  }

  return (
    <>
      <p className="comment-by">
        {isHidden ? (
          '가려진 글'
        ) : (
          <>
            <strong>{name || '이름 없음'}</strong> {isMine ? '나' : by}
          </>
        )}
        {', '}
        <time dateTime={`${at}+09:00`}>{formatAgo(at, now)}</time>
        {(isMine || isOwner) && (
          <button
            className="text-button"
            type="button"
            disabled={isBusy}
            onClick={() => void edit('remove')}
          >
            지우기
          </button>
        )}
        {!isMine && !isHidden && !isReported && (
          <button
            className="text-button"
            type="button"
            disabled={isBusy}
            onClick={() => {
              dialogRef.current?.showModal()
            }}
          >
            신고
          </button>
        )}
      </p>
      <p className={isHidden ? 'hidden-text' : 'written'}>
        {isHidden ? '신고가 모여 운영자가 볼 때까지 가려 두었어요.' : text}
      </p>
      <p role="status">{problem || (isReported && !isHidden && '신고했어요. 운영자가 볼게요.')}</p>
      <dialog ref={dialogRef} aria-label="글 신고하기">
        <h2>이 글을 신고할까요?</h2>
        <p>
          욕설, 광고, 종목 추천, 개인정보처럼 다른 사람에게 해가 되는 글을 신고해 주세요. 운영자가
          보고 지울지 정하고, {HIDE_AT}명이 신고하면 그때까지 가려져요.
        </p>
        <form method="dialog">
          <button className="text-button" type="submit">
            그만두기
          </button>
          <button className="button danger" type="button" onClick={() => void edit('report')}>
            신고하기
          </button>
        </form>
      </dialog>
    </>
  )
}
