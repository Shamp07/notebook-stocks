import { useRef } from 'react'
import { Link } from 'react-router'

import { Change } from '../components/Change'
import { findStock, INITIAL_CASH, priceOn, readLedger } from '../practice/engine'
import { formatNumber, formatSignedWon, formatWon } from '../lib/format'
import { resetNotebook, useNotebook } from '../practice/store'
import { hiddenMeta } from '../lib/seo'
import type { Route } from './+types/practice.journal'

export const meta: Route.MetaFunction = () => hiddenMeta('매매 일지 - 연습장')

export default function Journal() {
  const { seed, day, trades } = useNotebook()
  const { realized } = readLedger(trades)
  const dialogRef = useRef<HTMLDialogElement>(null)

  return (
    <>
      <h1>매매 일지</h1>
      {trades.length === 0 ? (
        <div className="empty">
          <p className="written">아직 아무것도 사지 않았다.</p>
          <Link className="button" to="/practice">
            연습 시세표에서 고르기
          </Link>
        </div>
      ) : (
        <ol className="journal">
          {trades.toReversed().map((trade) => {
            const stock = findStock(trade.stockId)
            if (!stock) return null
            const isBuy = trade.side === 'buy'
            const amount = trade.price * trade.quantity
            const profit = realized.get(trade.id) ?? 0
            return (
              <li key={trade.id}>
                <span className="journal-day">{trade.day}일째</span>
                <div>
                  <p className="journal-trade">
                    <Link to={`/practice/stocks/${stock.id}`}>{stock.name}</Link>{' '}
                    {formatNumber(trade.quantity)}
                    주를 {formatWon(trade.price)}에{' '}
                    <strong className={`pen ${isBuy ? 'up' : 'down'}`}>
                      {isBuy ? '샀다' : '팔았다'}
                    </strong>
                  </p>
                  {trade.memo && <p className="journal-memo written">{trade.memo}</p>}
                  <p className="journal-result">
                    {isBuy ? '그 뒤로 지금까지 ' : '이 거래로 '}
                    {isBuy ? (
                      <Change ratio={priceOn(seed, stock, day) / trade.price - 1} />
                    ) : (
                      <Change amount={formatSignedWon(profit)} ratio={profit / (amount - profit)} />
                    )}
                  </p>
                </div>
              </li>
            )
          })}
        </ol>
      )}

      {(trades.length > 0 || day > 1) && (
        <button
          className="text-button"
          type="button"
          onClick={() => {
            dialogRef.current?.showModal()
          }}
        >
          새 공책으로 처음부터 하기
        </button>
      )}
      <dialog ref={dialogRef} aria-labelledby="reset-title">
        <h2 id="reset-title">새 공책을 펼까요?</h2>
        <p>
          지금까지 쓴 거래와 이유가 모두 지워집니다. {formatWon(INITIAL_CASH)}과 새로운 시세로
          첫날부터 시작합니다.
        </p>
        <form method="dialog">
          <button className="text-button" type="submit">
            계속 쓰기
          </button>
          <button className="button danger" type="submit" onClick={resetNotebook}>
            지우고 새로 펴기
          </button>
        </form>
      </dialog>
    </>
  )
}
