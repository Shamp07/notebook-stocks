import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'

import { directionOf, formatMoney, formatPercent, formatSignedWon, formatTime } from '../lib/format'
import {
  type CheckTrade,
  looksUntil,
  needsLook,
  type Person,
  type Sale,
  withVerified,
} from './check'
import { marketTimeOf } from './marketHours'
import { codeOf, currencyOf, marketOf } from './stocks'
import { callPerson, type CheckAction, nowText } from './store'
import { TradingViewChart } from './TradingViewChart'

const DAY = 24 * 60 * 60 * 1000

/** 그 시각이 들어오는 가장 자세한 그래프. 위젯은 막대를 삼백 개쯤 보여 준다. */
function intervalOf(at: string): string {
  const days = (Date.parse(`${nowText()}Z`) - Date.parse(`${at}Z`)) / DAY
  if (days < 10) return '15'
  return days < 40 ? '60' : 'D'
}

/** 그 시각의 시세를 볼 수 있는 곳 */
function linksOf(symbol: string, at: string): { label: string; href: string }[] {
  const code = codeOf(symbol)
  if (marketOf(symbol) === 'us') {
    const query = `symbol=${encodeURIComponent(symbol)}&interval=${intervalOf(at)}`
    return [{ label: '큰 그래프', href: `https://kr.tradingview.com/chart/?${query}` }]
  }
  const time = at.replace(/\D/g, '').padEnd(14, '0')
  const base = 'https://finance.naver.com/item'
  return [
    { label: '그 시각 시세', href: `${base}/sise_time.naver?code=${code}&thistime=${time}` },
    { label: '날짜별 고가와 저가', href: `${base}/sise_day.naver?code=${code}` },
  ]
}

interface TradeProps {
  sale: Sale
  trade: CheckTrade
  isBusy: boolean
  /** 이 산 거래만 뺀다. 이 주식을 판 다른 거래의 이익에서도 빠진다. */
  onExclude: () => void
}

/** 그래프와 견줄 가격 하나 */
function TradeLine({ sale, trade, isBusy, onExclude }: TradeProps) {
  const { symbol } = sale
  const { side, at, price, state, agree } = trade
  const { local, isOpen } = marketTimeOf(symbol, at)
  const isBuy = side === 'buy'

  return (
    <li className={state === 'excluded' ? 'excluded' : ''}>
      <p>
        <span className={isBuy ? 'up' : 'down'}>{isBuy ? '샀다' : '팔았다'}</span>{' '}
        <strong className="written">{formatMoney(price, currencyOf(symbol))}</strong>
      </p>
      <p>
        <strong>{formatTime(at)}</strong>
        {local && `, 뉴욕 ${formatTime(local)}`}
        {isOpen ? ', 장중' : ', 정규장이 아닐 때'}
      </p>
      <p className="trade-links">
        {linksOf(symbol, at).map(({ label, href }) => (
          <a key={label} href={href} target="_blank" rel="noopener nofollow noreferrer">
            {label}
          </a>
        ))}
        {agree > 0 && <span>다른 {agree}명도 비슷하게 적었어요.</span>}
        {state === 'verified' && <span>앞에서 확인했어요.</span>}
        {isBuy && sale.trades.length > 2 && state !== 'excluded' && (
          <button className="text-button" type="button" disabled={isBusy} onClick={onExclude}>
            이 산 거래만 빼기
          </button>
        )}
      </p>
    </li>
  )
}

const labels = {
  new: '볼 것',
  verified: '맞음',
  excluded: '뺌',
  loss: '손해',
}

type Filter = keyof typeof labels

const kindOf = (sale: Sale): Filter =>
  sale.state === 'new' && !needsLook(sale) ? 'loss' : sale.state

/** 목록에 한 번에 늘어놓는 줄 수 */
const ROWS = 50

interface Props {
  id: string
  /** 처음에 볼 판 거래. 없으면 볼 까닭이 있는 것부터 */
  first: number | null
}

/**
 * 한 사람의 판 거래를 하나씩 그래프와 견주어 본다.
 * 이익이 큰 것부터 나오고, 맞다고 하면 바로 다음 것으로 넘어간다.
 */
export function PersonCheck({ id, first }: Props) {
  const [person, setPerson] = useState<Person>()
  const [problem, setProblem] = useState('')
  const [chosen, setChosen] = useState(first)
  const [skipped, setSkipped] = useState<number[]>([])
  const [isBusy, setIsBusy] = useState(false)
  const [filter, setFilter] = useState<Filter>('new')
  const [rows, setRows] = useState(ROWS)
  const okRef = useRef<HTMLButtonElement>(null)
  const allRef = useRef<HTMLDialogElement>(null)
  /** 아직 보내지 않은 것. 하나씩 차례로 보내고, 밀린 '맞아요'는 하나로 묶는다. */
  const waiting = useRef<CheckAction[]>([])
  const sending = useRef<Promise<void> | null>(null)

  useEffect(() => {
    let isGone = false
    void callPerson({ id }).then((reply) => {
      if (isGone) return
      if ('person' in reply) setPerson(reply.person)
      setProblem('problem' in reply ? reply.problem : '')
    })
    return () => {
      isGone = true
    }
  }, [id])

  const sendAll = async () => {
    let latest: Awaited<ReturnType<typeof callPerson>> | null = null
    for (let next = waiting.current.shift(); next; next = waiting.current.shift()) {
      latest = await callPerson(next)
      if ('problem' in latest) {
        // 보내지 못했으면 화면에 먼저 옮겨 둔 것이 틀릴 수 있으므로 다시 읽는다.
        setProblem(latest.problem)
        waiting.current = []
        latest = await callPerson({ id })
      }
    }
    if (latest && 'person' in latest) setPerson(latest.person)
    sending.current = null
  }

  const act = (action: CheckAction): Promise<void> => {
    const last = waiting.current.at(-1)
    const isMore = action.type === 'judge' && last?.type === 'judge' && last.verdict === 'verified'
    if (isMore && action.verdict === 'verified') {
      const records = [...new Set([...last.records, ...action.records])]
      waiting.current.splice(-1, 1, { ...action, records })
    } else {
      waiting.current.push(action)
    }
    sending.current ??= sendAll()
    return sending.current
  }

  const wait = async (action: CheckAction) => {
    setIsBusy(true)
    await act(action)
    setIsBusy(false)
  }

  if (!person) return <p role="status">{problem || '불러오고 있어요.'}</p>

  const { name, profit, isMuted, sales } = person
  const queue = sales.filter(needsLook)
  const sale =
    sales.find((one) => one.id === chosen) ??
    queue.find((one) => !skipped.includes(one.id)) ??
    queue[0]
  const total = sales.reduce((sum, { counted }) => sum + Math.max(0, counted), 0)
  const unseen = queue.reduce((sum, { counted }) => sum + counted, 0)
  const share = total > 0 ? Math.floor((1 - unseen / total) * 100) : 100
  const enough = looksUntil(sales, 0.9)
  const last = sale?.trades.at(-1)

  /** 다음 것으로 넘어가고, 엔터만 눌러 이어서 볼 수 있게 단추에 커서를 둔다. */
  const moveOn = () => {
    setChosen(null)
    setProblem('')
    okRef.current?.focus({ preventScroll: true })
  }

  const verify = (list: Sale[]) => {
    const records = list.flatMap(({ trades }) =>
      trades.filter(({ state }) => state !== 'excluded').map((trade) => trade.id),
    )
    setPerson(withVerified(person, records))
    void act({ type: 'judge', id, records: [...new Set(records)], verdict: 'verified' })
    moveOn()
  }

  const mark = async (records: number[], verdict: 'new' | 'excluded') => {
    await wait({ type: 'judge', id, records, verdict })
    if (verdict === 'excluded') moveOn()
  }

  const shown = sales.filter((one) => kindOf(one) === filter)

  return (
    <>
      <Link className="back" to="/check">
        ← 확인할 것 모두 보기
      </Link>
      <h1>
        {name || '이름 없음'} <small className="stock-code">{id}</small>
      </h1>
      <p>
        순위 이익 <strong>{formatSignedWon(profit)}</strong>. {sales.length}번 팔아{' '}
        {sales.filter((one) => one.profit > 0).length}번 벌었어요.
      </p>
      <div className="check-progress">
        <progress max={100} value={share} aria-label="확인한 이익" />
        <p>
          이익의 <strong>{share}%</strong>를 확인했어요.{' '}
          {queue.length > 0 && enough > 0 && enough < queue.length && (
            <>
              이익이 큰 <strong>{enough}건</strong>만 더 보면 90%예요.
            </>
          )}
          {queue.length > 0 && enough === queue.length && <>{enough}건 남았어요.</>}
        </p>
      </div>
      <p role="status">{problem}</p>

      {sale ? (
        <section className="check-sale">
          <h2>
            {sale.stock} <small className="stock-code">{codeOf(sale.symbol)}</small>{' '}
            <span className={`pen ${directionOf(sale.profit)}`}>
              {formatSignedWon(sale.profit)}
            </span>
          </h2>
          {sale.doubts.map((doubt) => (
            <p key={doubt} className="doubt">
              {doubt}
            </p>
          ))}
          <ol className="check-trades">
            {sale.trades.map((trade) => (
              <TradeLine
                key={trade.id}
                sale={sale}
                trade={trade}
                isBusy={isBusy}
                onExclude={() => void mark([trade.id], 'excluded')}
              />
            ))}
          </ol>
          {last && sale.trades[0] && (
            <p className="converted">
              첫 매수에서 매도까지 1주 가격이 {formatPercent(last.price / sale.trades[0].price - 1)}{' '}
              움직였어요.
            </p>
          )}
          <div className="check-actions">
            {sale.state === 'new' ? (
              <>
                <button
                  ref={okRef}
                  className="button"
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    verify([sale])
                  }}
                >
                  가격이 맞아요
                </button>
                <button
                  className="button danger"
                  type="button"
                  disabled={isBusy}
                  onClick={() => void mark([sale.id], 'excluded')}
                >
                  순위에서 빼기
                </button>
                {queue.length > 1 && (
                  <button
                    className="text-button"
                    type="button"
                    onClick={() => {
                      setSkipped([...skipped.filter((one) => one !== sale.id), sale.id])
                      setChosen(null)
                    }}
                  >
                    나중에 보기
                  </button>
                )}
              </>
            ) : (
              <>
                <p>{sale.state === 'verified' ? '맞다고 한 거래예요.' : '순위에서 뺀 거래예요.'}</p>
                <button
                  className="button"
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    void mark(
                      sale.trades.map((trade) => trade.id),
                      'new',
                    )
                  }
                >
                  다시 정하기
                </button>
              </>
            )}
          </div>
          {marketOf(sale.symbol) === 'us' && last ? (
            <>
              <TradingViewChart
                symbol={sale.symbol}
                name={sale.stock}
                size="full"
                interval={intervalOf(sale.trades[0]?.at ?? last.at)}
              />
              <p className="converted">
                그 시각의 막대를 짚으면 왼쪽 위에 <strong>고가와 저가</strong>가 나와요. 적은 가격이
                그 사이에 있으면 맞는 거래예요. 15분 늦은 시세라 조금 앞의 막대일 수 있어요.
              </p>
            </>
          ) : (
            <p className="converted">
              그 시각이나 그날의 <strong>고가와 저가 사이</strong>에 적은 가격이 있으면 맞는
              거래예요.
            </p>
          )}
        </section>
      ) : (
        <p className="written pen">이 사람의 거래는 다 봤다.</p>
      )}

      {queue.length > 1 && (
        <p>
          <button
            className="text-button"
            type="button"
            onClick={() => {
              allRef.current?.showModal()
            }}
          >
            남은 {queue.length}건 모두 맞다고 하기
          </button>
        </p>
      )}

      <section className="check-list">
        <h2>판 거래 모두 보기</h2>
        <fieldset className="choices">
          <legend className="visually-hidden">볼 거래</legend>
          {(['new', 'verified', 'excluded', 'loss'] as const).map((kind) => (
            <label key={kind}>
              <input
                type="radio"
                name="kind"
                checked={filter === kind}
                onChange={() => {
                  setFilter(kind)
                  setRows(ROWS)
                }}
              />
              <span>
                {labels[kind]} {sales.filter((one) => kindOf(one) === kind).length}
              </span>
            </label>
          ))}
        </fieldset>
        {filter === 'loss' && (
          <p className="footnote">손해 본 거래는 순위를 올리지 않아 보지 않아도 돼요.</p>
        )}
        <ol>
          {shown.slice(0, rows).map((one) => (
            <li key={one.id}>
              <button
                className={one.id === sale?.id ? 'current' : ''}
                type="button"
                onClick={() => {
                  setChosen(one.id)
                  window.scrollTo({ top: 0 })
                }}
              >
                <span>{formatTime(one.trades.at(-1)?.at.slice(0, 16) ?? '')}</span>
                <strong>{one.stock}</strong>
                <span className={`pen ${directionOf(one.profit)}`}>
                  {formatSignedWon(one.profit)}
                </span>
                {one.doubts.length > 0 && <span className="doubt">{one.doubts[0]}</span>}
              </button>
            </li>
          ))}
        </ol>
        {shown.length > rows && (
          <button
            className="text-button"
            type="button"
            onClick={() => {
              setRows(rows + ROWS * 4)
            }}
          >
            {shown.length - rows}건 더 보기
          </button>
        )}
      </section>

      <section>
        <h2>글쓰기</h2>
        <p>
          막으면 댓글과 라운지에 글을 쓰거나 신고할 수 없고, 순위와 뉴스에 이름이 보이지 않아요.
        </p>
        <button
          className="text-button"
          type="button"
          disabled={isBusy}
          onClick={() => void wait({ type: 'mute', id, isMuted: !isMuted })}
        >
          {isMuted ? '다시 쓰게 하기' : '글쓰기 막기'}
        </button>
      </section>

      <dialog ref={allRef} aria-labelledby="all-title">
        <h2 id="all-title">남은 {queue.length}건을 모두 맞다고 할까요?</h2>
        <p>
          합쳐서 {formatSignedWon(unseen)}이에요.
          {queue.some(({ doubts }) => doubts.length > 0) &&
            ` 수상한 거래도 ${String(queue.filter(({ doubts }) => doubts.length > 0).length)}건 들어 있어요.`}{' '}
          나중에 하나씩 되돌릴 수 있어요.
        </p>
        <form method="dialog">
          <button className="text-button" type="submit">
            그만두기
          </button>
          <button
            className="button"
            type="submit"
            onClick={() => {
              verify(queue)
            }}
          >
            모두 맞아요
          </button>
        </form>
      </dialog>
    </>
  )
}
