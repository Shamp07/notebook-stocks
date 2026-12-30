import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'

import { Change } from '../components/Change'
import { formatShares, formatSignedWon, formatTime } from '../lib/format'
import { useRate } from '../notebook/exchange'
import {
  type Closing,
  createNotebook,
  eraseRecord,
  isLocked,
  lastPriceOf,
  LOCK_MINUTES,
  type Notebook,
  readLedger,
  sortRecords,
  type TradeRecord,
} from '../notebook/records'
import { currencyOf, pathOf } from '../notebook/stocks'
import { TradeText } from '../notebook/TradeText'
import { nameOf, nowText, updateNotebook, useNotebook } from '../notebook/store'
import type { Route } from './+types/_paper.journal'

export const meta: Route.MetaFunction = () => [{ title: '매매 일지 - 공책 주식' }]

interface ResultProps {
  notebook: Notebook
  record: TradeRecord
  closings: Closing[]
  /** 지금 1달러에 몇 원인지 */
  dollar: number | undefined
}

/** 그 거래가 어떻게 됐는지 한 줄로 */
function Result({ notebook, record, closings, dollar }: ResultProps) {
  const own = closings.filter(({ buy, sell }) => buy.id === record.id || sell.id === record.id)
  const profit = own.reduce((sum, closing) => sum + closing.profit, 0)
  const cost = own.reduce((sum, closing) => sum + closing.cost, 0)
  const left = Number(
    (record.quantity - own.reduce((sum, closing) => sum + closing.quantity, 0)).toFixed(8),
  )
  const rate = currencyOf(record.symbol) === 'USD' ? (dollar ?? record.rate) : 1
  const last = lastPriceOf(notebook, record.symbol)
  const change = own.length > 0 && (
    <Change amount={formatSignedWon(profit)} ratio={cost > 0 ? profit / cost : 0} />
  )

  if (record.side === 'sell') return <>이 거래로 {change}</>
  return (
    <>
      {change && <>판 만큼은 {change}</>}
      {change && left > 0 && ', '}
      {left > 0 && (
        <>
          {formatShares(left)}주는 아직 가지고 있다{' '}
          {last && last.at > record.at && (
            <Change ratio={(last.price * rate) / (record.price * record.rate) - 1} />
          )}
        </>
      )}
    </>
  )
}

/** 화면을 켜 둔 채 시간이 지나도 잠긴 것이 보이도록 하는 지금 시각 */
function useNow(): string {
  const [now, setNow] = useState(nowText)
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(nowText())
    }, 10_000)
    return () => {
      clearInterval(timer)
    }
  }, [])
  return now
}

export default function Journal() {
  const now = useNow()
  const notebook = useNotebook()
  const { records } = notebook
  const { closings } = readLedger(notebook)
  const today = useRate()
  const [target, setTarget] = useState<TradeRecord | null>(null)
  const eraseRef = useRef<HTMLDialogElement>(null)
  const resetRef = useRef<HTMLDialogElement>(null)
  const erased = target && eraseRecord(notebook, target.id, now)

  return (
    <>
      <h1>매매 일지</h1>
      {records.length === 0 ? (
        <div className="empty">
          <p className="written">아직 아무것도 적지 않았다.</p>
          <Link className="button" to="/market">
            그래프 보러 가기
          </Link>
        </div>
      ) : (
        <>
          <ol className="journal records">
            {sortRecords(records)
              .toReversed()
              .map((record) => {
                return (
                  <li key={record.id}>
                    <span className="journal-day">{formatTime(record.at)}</span>
                    <div>
                      <p className="journal-trade">
                        <Link to={pathOf(record.symbol)}>{nameOf(notebook, record.symbol)}</Link>{' '}
                        <TradeText record={record} />
                      </p>
                      {(record.reason || record.memo) && (
                        <p className="journal-memo written">
                          {[record.reason, record.memo].filter(Boolean).join('\n')}
                        </p>
                      )}
                      <p className="journal-result">
                        <Result
                          notebook={notebook}
                          record={record}
                          closings={closings}
                          dollar={today?.won}
                        />
                      </p>
                    </div>
                    <div className="journal-tools">
                      <Link to={`${pathOf(record.symbol)}?edit=${String(record.id)}`}>
                        {isLocked(record, now) ? '이유 고치기' : '고치기'}
                      </Link>
                      {!isLocked(record, now) && (
                        <button
                          className="text-button"
                          type="button"
                          onClick={() => {
                            setTarget(record)
                            eraseRef.current?.showModal()
                          }}
                        >
                          지우기
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
          </ol>
          <p className="footnote">
            가격과 금액은 적은 뒤 {LOCK_MINUTES}분까지만 고치거나 지울 수 있습니다. 이유는 언제든
            고칠 수 있습니다.
          </p>
          <button
            className="text-button"
            type="button"
            onClick={() => {
              resetRef.current?.showModal()
            }}
          >
            새 공책으로 처음부터 하기
          </button>
        </>
      )}

      <dialog ref={eraseRef} aria-labelledby="erase-title">
        <h2 id="erase-title">{erased ? '이 기록을 지울까요?' : '이 기록은 지울 수 없어요'}</h2>
        <p>
          {erased
            ? '지운 기록은 되돌릴 수 없습니다.'
            : target && isLocked(target, now)
              ? `적은 지 ${String(LOCK_MINUTES)}분이 지났습니다.`
              : '지우면 뒤에 적은 거래의 돈이나 주식이 모자라게 됩니다. 뒤의 거래부터 지워 주세요.'}
        </p>
        <form method="dialog">
          <button className="text-button" type="submit">
            {erased ? '그대로 두기' : '닫기'}
          </button>
          {erased && (
            <button
              className="button danger"
              type="button"
              onClick={() => {
                eraseRef.current?.close()
                updateNotebook((current) => eraseRecord(current, target.id, nowText()) ?? current)
              }}
            >
              지우기
            </button>
          )}
        </form>
      </dialog>

      <dialog ref={resetRef} aria-labelledby="reset-title">
        <h2 id="reset-title">새 공책을 펼까요?</h2>
        <p>지금까지 적은 거래와 이유가 모두 지워집니다. 되돌릴 수 없습니다.</p>
        <form method="dialog">
          <button className="text-button" type="submit">
            계속 쓰기
          </button>
          <button
            className="button danger"
            type="submit"
            onClick={() => {
              updateNotebook(({ name, added }) => ({ ...createNotebook(), name, added }))
            }}
          >
            지우고 새로 펴기
          </button>
        </form>
      </dialog>
    </>
  )
}
