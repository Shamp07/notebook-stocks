import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import { formatAgo, formatSignedWon } from '../lib/format'
import { hiddenMeta } from '../lib/seo'
import type { PersonSummary } from '../notebook/check'
import type { CommentEdit, Reported } from '../notebook/comments'
import { PersonCheck } from '../notebook/PersonCheck'
import { TOP } from '../notebook/ranking'
import {
  callCheckList,
  callLounge,
  callNews,
  callPerson,
  type CheckList,
  useAccount,
} from '../notebook/store'
import { useNow } from '../notebook/useNow'
import type { Route } from './+types/_paper.check'

export const meta: Route.MetaFunction = () => hiddenMeta('순위와 신고 확인')

const nameOf = (name: string): string => name || '이름 없음'

function PersonLine({ person }: { person: PersonSummary }) {
  const { id, name, profit, left, doubtful, share } = person
  return (
    <li>
      <Link to={`/check?id=${id}`}>
        <strong>{nameOf(name)}</strong> <small>{id}</small>
      </Link>
      <span className="pen">{formatSignedWon(profit)}</span>
      <p>
        {left === 0 ? (
          '다 봤어요'
        ) : (
          <>
            {left}건 남음, 이익의 {Math.floor(share * 100)}% 확인
          </>
        )}
        {doubtful > 0 && <strong className="up"> 수상한 거래 {doubtful}건</strong>}
      </p>
    </li>
  )
}

interface ReportedProps {
  item: Reported
  isMuted: boolean
  onDone: () => Promise<void>
}

/** 신고된 글 하나. 지우거나, 괜찮다고 하거나, 쓴 사람을 막는다. */
function ReportedLine({ item, isMuted, onDone }: ReportedProps) {
  const { place, news, comment, reporters } = item
  const now = useNow()
  const [problem, setProblem] = useState('')
  const [isBusy, setIsBusy] = useState(false)

  const run = async (ask: () => Promise<object>) => {
    setIsBusy(true)
    const reply = await ask()
    if ('problem' in reply) setProblem(String(reply.problem))
    else await onDone()
    setIsBusy(false)
  }
  const edit = (type: CommentEdit) => () =>
    place === 'news'
      ? callNews({ type, news, comment: comment.id })
      : callLounge({ type, post: comment.id })

  return (
    <li>
      <p className="comment-by">
        <strong>{nameOf(comment.name)}</strong> {comment.by}, {formatAgo(comment.at, now)},{' '}
        {place === 'news' ? '뉴스의 댓글' : '라운지'}
      </p>
      <p className="written">{comment.text}</p>
      <p className="comment-by">
        {reporters.length}명이 신고 ({reporters.join(', ')})
      </p>
      <div className="check-actions">
        <button
          className="button danger"
          type="button"
          disabled={isBusy}
          onClick={() => void run(edit('remove'))}
        >
          지우기
        </button>
        <button
          className="button"
          type="button"
          disabled={isBusy}
          onClick={() => void run(edit('clear'))}
        >
          괜찮은 글이에요
        </button>
        {!isMuted && (
          <button
            className="text-button"
            type="button"
            disabled={isBusy}
            onClick={() =>
              void run(() => callPerson({ type: 'mute', id: comment.by, isMuted: true }))
            }
          >
            이 사람 글쓰기 막기
          </button>
        )}
      </div>
      <p role="status">{problem}</p>
    </li>
  )
}

function CheckHome() {
  const [reply, setReply] = useState<CheckList | { problem: string }>()

  useEffect(() => {
    let isGone = false
    void callCheckList().then((next) => {
      if (!isGone) setReply(next)
    })
    return () => {
      isGone = true
    }
  }, [])

  const reload = async () => {
    setReply(await callCheckList())
  }

  const list = reply && 'people' in reply ? reply : undefined
  const problem = reply && 'problem' in reply ? reply.problem : ''
  const { people = [], doubts = [], reported = [], muted = [] } = list ?? {}
  const top = people.slice(0, TOP)
  const others = people.slice(TOP)

  return (
    <>
      <h1>순위와 신고 확인</h1>
      <p role="status">{problem || (list ? '' : '불러오고 있어요.')}</p>
      {list && (
        <>
          <section className="check-book">
            <h2>순위 TOP {TOP}</h2>
            <p>이름을 누르면 판 거래를 이익이 큰 것부터 하나씩 그래프와 견주어 볼 수 있어요.</p>
            {top.length === 0 && <p className="written pen">아직 아무도 없다.</p>}
            <ol className="check-people">
              {top.map((person) => (
                <PersonLine key={person.id} person={person} />
              ))}
            </ol>
            {others.length > 0 && (
              <details>
                <summary>그 아래 {others.length}명</summary>
                <ol className="check-people" start={TOP + 1}>
                  {others.map((person) => (
                    <PersonLine key={person.id} person={person} />
                  ))}
                </ol>
              </details>
            )}
          </section>

          <section className="check-book">
            <h2>수상한 거래 {doubts.length > 0 && doubts.length}</h2>
            <p>
              적힌 기록끼리 비교해 고른 것이에요. 시세와 견준 것이 아니니 그래프를 보고 정해 주세요.
            </p>
            {doubts.length === 0 && <p className="written pen">수상한 거래가 없다.</p>}
            <ol className="check-people">
              {doubts.map((doubt) => (
                <li key={`${doubt.owner} ${String(doubt.id)}`}>
                  <Link to={`/check?id=${doubt.owner}&sale=${String(doubt.id)}`}>
                    <strong>{nameOf(doubt.name)}</strong>, {doubt.stock}
                  </Link>
                  <span className="pen up">{formatSignedWon(doubt.counted)}</span>
                  <p>{doubt.doubts.join(', ')}</p>
                </li>
              ))}
            </ol>
          </section>

          <section className="check-book">
            <h2>신고된 글 {reported.length > 0 && reported.length}</h2>
            {reported.length === 0 && <p className="written pen">신고된 글이 없다.</p>}
            <ol className="comments">
              {reported.map((item) => (
                <ReportedLine
                  key={item.comment.id}
                  item={item}
                  isMuted={muted.some(({ id }) => id === item.comment.by)}
                  onDone={reload}
                />
              ))}
            </ol>
          </section>

          {muted.length > 0 && (
            <section className="check-book">
              <h2>글쓰기를 막은 사람</h2>
              <ol className="check-people">
                {muted.map(({ id, name }) => (
                  <li key={id}>
                    <Link to={`/check?id=${id}`}>
                      <strong>{nameOf(name)}</strong> <small>{id}</small>
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </>
      )}
    </>
  )
}

export default function Check() {
  const { code } = useAccount()
  const [search] = useSearchParams()
  const id = search.get('id')
  const sale = Number(search.get('sale'))
  return id ? (
    <PersonCheck key={`${id} ${String(sale)}`} id={id} first={sale || null} />
  ) : (
    // 다른 공책을 열면 처음부터 다시 읽는다.
    <CheckHome key={code} />
  )
}
