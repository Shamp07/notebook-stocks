import { useEffect, useState } from 'react'

import { formatSignedWon, formatTime } from '../lib/format'
import type { CheckBook, CheckRow } from '../notebook/check'
import { callCheck, useAccount } from '../notebook/store'
import { codeOf, marketOf } from '../notebook/stocks'
import { TradeText } from '../notebook/TradeText'
import type { Route } from './+types/_paper.check'

export const meta: Route.MetaFunction = () => [
  { title: '순위 확인 - 공책 주식' },
  { name: 'robots', content: 'noindex' },
]

const needsLook = ({ doubts, isExcluded }: CheckRow): boolean => doubts.length > 0 || isExcluded

function chartOf(symbol: string): string {
  return marketOf(symbol) === 'kr'
    ? `https://finance.naver.com/item/main.naver?code=${codeOf(symbol)}`
    : `https://kr.tradingview.com/chart/?symbol=${encodeURIComponent(symbol)}`
}

export default function Check() {
  const { code } = useAccount()
  const [books, setBooks] = useState<CheckBook[]>()
  const [problem, setProblem] = useState('')
  const [isAll, setIsAll] = useState(false)
  const [isBusy, setIsBusy] = useState(false)

  useEffect(() => {
    let isGone = false
    void callCheck().then((reply) => {
      if (isGone) return
      setBooks('books' in reply ? reply.books : undefined)
      setProblem('problem' in reply ? reply.problem : '')
    })
    return () => {
      isGone = true
    }
    // eslint-disable-next-line react/exhaustive-effect-dependencies -- 다른 공책을 열면 다시 읽는다
  }, [code])

  const toggle = async (id: string, row: CheckRow) => {
    setIsBusy(true)
    const reply = await callCheck({ id, record: row.id, isExcluded: !row.isExcluded })
    if ('books' in reply) setBooks(reply.books)
    setProblem('problem' in reply ? reply.problem : '')
    setIsBusy(false)
  }

  const shown = (books ?? [])
    .map((book) => ({ ...book, rows: isAll ? book.rows : book.rows.filter(needsLook) }))
    .filter(({ rows }) => rows.length > 0)

  return (
    <>
      <h1>순위 확인</h1>
      <p>
        그래프에서 그 시각의 가격을 직접 보고, 많이 다르면 빼 주세요. 산 거래나 판 거래 하나만 빼도
        그 이익은 순위에서 빠져요. 그 사람의 공책은 바뀌지 않아요.
      </p>
      <p role="status">{problem || (books ? '' : '불러오고 있어요.')}</p>
      {books && (
        <fieldset className="choices check-tools">
          <legend className="visually-hidden">볼 거래</legend>
          {[false, true].map((value) => (
            <label key={String(value)}>
              <input
                type="radio"
                name="scope"
                checked={isAll === value}
                onChange={() => {
                  setIsAll(value)
                }}
              />
              <span>{value ? '모두' : '확인할 것'}</span>
            </label>
          ))}
        </fieldset>
      )}
      {books && shown.length === 0 && (
        <p className="written pen">
          {isAll ? '아직 순위에 오른 거래가 없다.' : '확인할 거래가 없다.'}
        </p>
      )}
      {shown.map(({ id, name, profit, rows }) => (
        <section className="check-book" key={id}>
          <h2>
            {name || '이름 없음'}{' '}
            <small>
              {id}, 순위 이익 {formatSignedWon(profit)}
            </small>
          </h2>
          <ol className="journal records">
            {rows.map((row) => (
              <li key={row.id} className={row.isExcluded ? 'excluded' : ''}>
                <span className="journal-day">{formatTime(row.at)}</span>
                <div>
                  <p className="journal-trade">
                    {row.stock} <TradeText record={row} />
                  </p>
                  {row.doubts.map((doubt) => (
                    <p key={doubt} className="journal-result doubt">
                      {doubt}
                    </p>
                  ))}
                  <p className="journal-result">
                    이 거래의 손익 {formatSignedWon(row.profit)}
                    {row.isExcluded && ', 순위에서 뺐어요'}
                  </p>
                </div>
                <div className="journal-tools">
                  <a href={chartOf(row.symbol)} target="_blank" rel="noopener nofollow noreferrer">
                    그래프 보기
                  </a>
                  <button
                    className="text-button"
                    type="button"
                    disabled={isBusy}
                    onClick={() => void toggle(id, row)}
                  >
                    {row.isExcluded ? '다시 넣기' : '순위에서 빼기'}
                  </button>
                </div>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </>
  )
}
