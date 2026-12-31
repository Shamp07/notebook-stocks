import { type SyntheticEvent, useEffect, useState } from 'react'
import { Link } from 'react-router'

import { formatNumber, formatPercent, formatTime, formatWon } from '../lib/format'
import { type Article, COMMENT_MAX, NEWS_PROFIT, type NewsAction } from '../notebook/news'
import { callNews, useAccount, useNotebook } from '../notebook/store'
import { pathOf } from '../notebook/stocks'
import { pageMeta } from '../lib/seo'
import type { Route } from './+types/_paper.news'

export const meta: Route.MetaFunction = () =>
  pageMeta({
    title: '모의투자 뉴스, 크게 번 거래 - 공책 주식',
    description:
      '공책 주식에서 한 번 팔아 30만 원 이상 번 모의투자 거래를 소식으로 전합니다. 어떤 종목을 얼마에 사고팔았는지 보고 하트와 댓글을 남겨 보세요.',
    path: '/news',
  })

/** 1,234,567원을 "123만 원"으로 */
function roughWon(value: number): string {
  return `${formatNumber(Math.floor(value / 10_000))}만 원`
}

type Act = (action: NewsAction) => Promise<string>

function CommentForm({ news, act }: { news: string; act: Act }) {
  const { name } = useNotebook()
  const [text, setText] = useState('')
  const [problem, setProblem] = useState('')
  const [isBusy, setIsBusy] = useState(false)

  const write = async () => {
    setIsBusy(true)
    const failure = await act({ type: 'comment', news, text })
    setProblem(failure)
    if (!failure) setText('')
    setIsBusy(false)
  }

  const handleSubmit = (event: SyntheticEvent) => {
    event.preventDefault()
    if (!isBusy && text.trim()) void write()
  }

  return (
    <form className="comment-form" onSubmit={handleSubmit}>
      <input
        className="line-input written"
        aria-label="댓글"
        placeholder="댓글 쓰기"
        value={text}
        maxLength={COMMENT_MAX}
        autoComplete="off"
        enterKeyHint="send"
        onChange={(event) => {
          setText(event.target.value)
        }}
      />
      <button className="text-button" type="submit" disabled={isBusy || !text.trim()}>
        달기
      </button>
      {!name && text && (
        <p>
          이름 없이 번호만 보여요. <Link to="/settings">이름 쓰기</Link>
        </p>
      )}
      <p role="status">{problem}</p>
    </form>
  )
}

function Story({ article, act }: { article: Article; act: Act }) {
  const { id, owner, name, symbol, stock, at, cost, profit, hearts, isHearted, comments } = article
  const [isOpen, setIsOpen] = useState(false)
  const [problem, setProblem] = useState('')
  const [isBusy, setIsBusy] = useState(false)

  const run = async (action: NewsAction) => {
    setIsBusy(true)
    setProblem(await act(action))
    setIsBusy(false)
  }

  return (
    <article className="story">
      <h2>
        {name || owner}, {stock} 팔아 <span className="up">{roughWon(profit)}</span> 벌었다
      </h2>
      <p>
        {formatWon(cost)}에 산 <Link to={pathOf(symbol)}>{stock}</Link> 주식을{' '}
        {formatWon(cost + profit)}에 팔았다. 수익률 {formatPercent(profit / cost)}.
      </p>
      <p className="story-by">
        {formatTime(at)}, 공책 {owner}
      </p>
      <div className="story-tools">
        <button
          className={`heart ${isHearted ? 'on' : ''}`}
          type="button"
          aria-pressed={isHearted}
          disabled={isBusy}
          onClick={() => void run({ type: 'heart', news: id, isOn: !isHearted })}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 20.5C6.5 16.4 3 13.2 3 9.1 3 6.3 5.1 4.2 7.7 4.2c1.7 0 3.3.9 4.3 2.4 1-1.5 2.6-2.4 4.3-2.4 2.6 0 4.7 2.1 4.7 4.9 0 4.1-3.5 7.3-9 11.4z" />
          </svg>
          <span className="visually-hidden">하트</span> {hearts}
        </button>
        <button
          className="text-button"
          type="button"
          aria-expanded={isOpen}
          onClick={() => {
            setIsOpen(!isOpen)
          }}
        >
          댓글 {comments.length}
        </button>
      </div>
      <p role="status">{problem}</p>
      {isOpen && (
        <div className="comments">
          <ul>
            {comments.map((comment) => (
              <li key={comment.id}>
                <p className="comment-by">
                  <strong>{comment.name || '이름 없음'}</strong> {comment.by}
                  {', '}
                  {formatTime(comment.at)}
                  {comment.canRemove && (
                    <button
                      className="text-button"
                      type="button"
                      disabled={isBusy}
                      onClick={() => void run({ type: 'remove', news: id, comment: comment.id })}
                    >
                      지우기
                    </button>
                  )}
                </p>
                <p className="written">{comment.text}</p>
              </li>
            ))}
          </ul>
          <CommentForm news={id} act={act} />
        </div>
      )}
    </article>
  )
}

export default function News() {
  const { code } = useAccount()
  const [articles, setArticles] = useState<Article[]>()
  const [problem, setProblem] = useState('')

  // 다른 사람의 하트와 댓글도 보이도록 이 탭으로 돌아올 때마다 다시 읽는다.
  useEffect(() => {
    let isGone = false
    const load = () => {
      if (document.visibilityState === 'hidden') return
      void callNews().then((reply) => {
        if (isGone) return
        if ('articles' in reply) setArticles(reply.articles)
        setProblem('problem' in reply ? '뉴스를 불러오지 못했어요.' : '')
      })
    }
    load()
    document.addEventListener('visibilitychange', load)
    return () => {
      isGone = true
      document.removeEventListener('visibilitychange', load)
    }
    // eslint-disable-next-line react/exhaustive-effect-dependencies -- 다른 공책을 열면 다시 읽는다
  }, [code])

  /** 바뀐 뉴스만 갈아 끼운다. 하지 못했으면 까닭을 준다. */
  const act: Act = async (action) => {
    const reply = await callNews(action)
    if ('problem' in reply) return reply.problem
    const [next] = reply.articles
    if (next) setArticles((list) => list?.map((one) => (one.id === next.id ? next : one)))
    return ''
  }

  return (
    <>
      <h1>뉴스</h1>
      <p className="footnote">
        한 번 팔아 {roughWon(NEWS_PROFIT)} 이상 벌면 실려요. 가격은 각자 적은 것이고, 투자를 권하는
        글이 아니에요.
      </p>
      <p role="status">{problem || (articles ? '' : '불러오고 있어요.')}</p>
      {articles?.length === 0 && (
        <div className="empty">
          <p className="written">아직 실린 뉴스가 없다. 첫 주인공이 되어 보자.</p>
          <Link className="button" to="/market">
            그래프 보러 가기
          </Link>
        </div>
      )}
      {/* 사람들이 쓴 이름과 글이 검색 결과의 설명에 나오지 않게 한다. */}
      <div data-nosnippet>
        {articles?.map((article) => (
          <Story key={article.id} article={article} act={act} />
        ))}
      </div>
    </>
  )
}
