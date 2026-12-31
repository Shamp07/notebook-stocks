import { type SyntheticEvent, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'

import { Change } from '../components/Change'
import { InfoTip } from '../components/InfoTip'
import { formatMoney, formatShares, formatSignedWon, formatTime, formatWon } from '../lib/format'
import { decimalOf, digitsOf, withCommas } from '../lib/input'
import { type Action, RATE_CHANGED } from './actions'
import { formatRate, refreshRate, useRate } from './exchange'
import { reportMissing, type SlipStep } from './guide'
import { useLooks } from './looks'
import {
  availableCash,
  availableShares,
  floorShares,
  isLocked,
  lastPriceOf,
  LOCK_MINUTES,
  MEMO_MAX,
  type Notebook,
  readLedger,
  reasons,
  type Side,
  toMoney,
  type TradeRecord,
  wonOf,
} from './records'
import { NEWS_PROFIT } from './news'
import { gainOfSelling, readBrought } from './profit'
import { currencyOf } from './stocks'
import { TradeText } from './TradeText'
import { nowText, send, useAccount, useMyId } from './store'

const amounts = [
  { label: '10만 원', value: 100_000 },
  { label: '50만 원', value: 500_000 },
  { label: '100만 원', value: 1_000_000 },
]

/** 얼마어치인지 원으로 적었는지, 몇 주인지 적었는지 */
interface Size {
  unit: 'won' | 'shares'
  text: string
}

/** 가격을 그래프의 어디에서 읽는지 */
function PriceGuide({ isUsd }: { isUsd: boolean }) {
  if (!isUsd) {
    return (
      <>네이버 증권이나 TradingView에서 종목 이름 바로 아래에 가장 크게 적힌 숫자가 현재가예요.</>
    )
  }
  return (
    <>
      그래프 <strong>오른쪽 가격 눈금에 초록이나 빨강으로 칠해진 숫자</strong>가 현재가예요.
      ‘프리’나 ‘오버나잇’이 붙은 주황색, 보라색 숫자는 정규장이 아닐 때의 가격이라 보지 않아도 돼요.
      왼쪽 위의 <strong>‘종’</strong> 옆에도 현재가가 나오지만, 그래프를 짚으면 그 시각의 가격으로
      바뀌어요.
    </>
  )
}

interface Props {
  notebook: Notebook
  symbol: string
  /** 처음에 고를 쪽 */
  initialSide: Side
  /** 내 주식에서 확인하고 가져온 가격. 주소에 딸려 와 무엇이든 들어 있을 수 있다. */
  brought?: unknown
  /** 고칠 기록. 없으면 새로 적는다. */
  editing?: TradeRecord | undefined
  onEdited: () => void
}

export function RecordSlip({
  notebook,
  symbol,
  initialSide,
  brought: carried,
  editing,
  onEdited,
}: Props) {
  const currency = currencyOf(symbol)
  const isUsd = currency === 'USD'
  const { isImported } = useAccount()
  // 고칠 때는 그 기록이 없던 것으로 보고 남은 돈과 주식을 센다.
  const others = notebook.records.filter((record) => record.id !== editing?.id)

  const [side, setSide] = useState<Side>(editing?.side ?? initialSide)
  // 시간이 지나 가져온 가격이 사라져도, 이미 옮겨 적은 것은 그대로 둔다.
  const [brought] = useState(() => readBrought(carried, Date.now()))
  const [price, setPrice] = useState(String(editing?.price ?? brought ?? ''))
  /** null이면 사기는 비어 있고, 팔기는 전부 */
  const [size, setSize] = useState<Size | null>(
    editing ? { unit: 'shares', text: String(editing.quantity) } : null,
  )
  const [reason, setReason] = useState(editing?.reason ?? '')
  const [memo, setMemo] = useState(editing?.memo ?? '')
  const [receipt, setReceipt] = useState('')
  const [hasWritten, setHasWritten] = useState(false)
  const [isNews, setIsNews] = useState(false)
  const [isBusy, setIsBusy] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const priceRef = useRef<HTMLInputElement>(null)

  // 내 주식에서 '팔기'를 눌러 왔으면 바로 가격을 적게 한다.
  const isSelling = initialSide === 'sell' && !editing
  useEffect(() => {
    if (!isSelling) return
    if (brought) {
      // 가격은 이미 적혀 있으니 쪽지 전체를 보여 준다.
      formRef.current?.scrollIntoView({ block: 'start' })
      return
    }
    priceRef.current?.focus({ preventScroll: true })
    priceRef.current?.scrollIntoView({ block: 'center' })
  }, [isSelling, brought])

  // 나중에 산 가격을 확인할 수 있도록 언제나 적는 순간의 시각으로 남긴다. 고칠 때도 바꾸지 못한다.
  const at = editing?.at ?? nowText()
  const found = useRate()
  const isMemoOnly = editing !== undefined && isLocked(editing, nowText())
  // 고칠 때는 그때 적힌 환율을 그대로 쓴다.
  const keptRate = isUsd && editing ? editing.rate : 0
  const dollar = keptRate || (found?.won ?? 0)
  const rate = isUsd ? dollar : 1

  const priceValue = Number(price) || 0
  const perShare = priceValue * rate
  const shares = availableShares(others, symbol, at)
  const cash = availableCash({ start: notebook.start, records: others }, at)

  let quantity = 0
  if (size === null) quantity = side === 'sell' ? shares : 0
  else if (size.unit === 'shares') quantity = Number(size.text) || 0
  else if (perShare > 0) quantity = floorShares(Number(size.text) / perShare, symbol)
  const total = wonOf({ price: priceValue, rate, quantity })
  const last = lastPriceOf(notebook.records, symbol, useLooks(useMyId()).prices[symbol])

  const wonText = size?.unit === 'won' ? size.text : total > 0 ? String(total) : ''
  let sharesText = ''
  if (size?.unit === 'shares') sharesText = size.text
  else if (quantity > 0) sharesText = formatShares(quantity).replaceAll(',', '')

  let problem = ''
  if (side === 'sell' && shares === 0) problem = '가진 주식이 없어요.'
  else if (priceValue === 0) problem = '그래프에서 본 가격을 적어 주세요.'
  else if (rate === 0)
    problem =
      found === undefined
        ? '환율을 불러오고 있어요.'
        : '환율을 불러오지 못했어요. 잠시 뒤 다시 해 주세요.'
  else if (size?.unit === 'won' && Number(size.text) > 0 && quantity === 0)
    problem = `한 주가 ${formatWon(perShare)}이라 더 필요해요.`
  else if (quantity === 0 || total < 1) problem = '얼마어치인지 적어 주세요.'
  else if (side === 'buy' && total > cash) problem = `지갑에는 ${formatWon(cash)}이 있어요.`
  else if (side === 'sell' && quantity > shares)
    problem = `가진 ${formatShares(shares)}주, ${formatWon(perShare * shares)}어치까지 팔 수 있어요.`

  let missing: SlipStep = 'write'
  if (priceValue === 0 || rate === 0) missing = 'price'
  else if (problem) missing = 'amount'
  else if (!reason && !memo.trim()) missing = 'reason'
  useEffect(() => {
    reportMissing(missing)
  }, [missing])

  const verb = side === 'buy' ? '샀다' : '팔았다'
  const draft = { side, price: toMoney(priceValue), quantity, reason, memo }
  const gain =
    side === 'sell' && !problem
      ? gainOfSelling({ ...notebook, records: others }, { ...draft, symbol, rate, at })
      : null

  const save = async () => {
    let action: Action = { type: 'write', draft: { ...draft, symbol, rate } }
    if (editing) {
      const { id } = editing
      action = isMemoOnly ? { type: 'memo', id, reason, memo } : { type: 'change', id, draft }
    }
    setIsBusy(true)
    const reply = await send(action)
    setIsBusy(false)
    if ('problem' in reply) {
      if (reply.problem === RATE_CHANGED) void refreshRate(true)
      setReceipt(reply.problem)
      return
    }
    if (editing) {
      onEdited()
      return
    }

    const next = reply.notebook
    const id = next.records.at(-1)?.id
    const profit = readLedger(next)
      .closings.filter(({ sell }) => sell.id === id)
      .reduce((sum, closing) => sum + closing.profit, 0)
    setReceipt(
      side === 'buy'
        ? `${formatShares(quantity)}주를 ${formatWon(total)}에 샀다고 적었어요.`
        : `${formatSignedWon(profit)}으로 끝났어요.`,
    )
    setHasWritten(true)
    setIsNews(side === 'sell' && profit >= NEWS_PROFIT && !isImported)
    setPrice('')
    setSize(null)
    setReason('')
    setMemo('')
  }

  const handleSubmit = (event: SyntheticEvent) => {
    event.preventDefault()
    if (!isBusy && (isMemoOnly || !problem)) void save()
  }

  return (
    <form
      ref={formRef}
      className={`slip ${side}`}
      onSubmit={handleSubmit}
      onChange={() => {
        setReceipt('')
        setHasWritten(false)
      }}
    >
      <h2>{isMemoOnly ? '이유 고치기' : editing ? '기록 고치기' : '매매 쪽지'}</h2>
      {editing && isMemoOnly ? (
        <>
          <p>
            <TradeText record={editing} />
          </p>
          <p className="converted">
            {formatTime(editing.at)}에 적었어요. {LOCK_MINUTES}분이 지나 가격과 금액은 고칠 수
            없어요.
          </p>
        </>
      ) : (
        <>
          <fieldset className="choices sides">
            <legend className="visually-hidden">샀는지 팔았는지</legend>
            {(['buy', 'sell'] as const).map((value) => (
              <label key={value} className={value}>
                <input
                  type="radio"
                  name="side"
                  checked={side === value}
                  onChange={() => {
                    setSide(value)
                    setReason('')
                    if (!editing) setSize(null)
                  }}
                />
                <span>{value === 'buy' ? '샀다' : '팔았다'}</span>
              </label>
            ))}
          </fieldset>

          <div className="field" data-guide-target="price">
            <div className="tip-row">
              <label htmlFor="price">1주에 얼마 ({isUsd ? '달러' : '원'})</label>
              <InfoTip label="현재가를 어디서 보는지">
                <PriceGuide isUsd={isUsd} />
              </InfoTip>
            </div>
            <input
              id="price"
              ref={priceRef}
              className="line-input written"
              inputMode="decimal"
              autoComplete="off"
              placeholder={
                last ? `지난번 ${formatMoney(last.price, currency)}` : '그래프에서 본 가격'
              }
              value={isUsd ? price : withCommas(price)}
              aria-describedby="price-help slip-problem"
              onChange={(event) => {
                const text = event.target.value
                setPrice(isUsd ? decimalOf(text, 2) : digitsOf(text))
              }}
            />
            {brought !== null && price === String(brought) && (
              <p className="converted">
                방금 확인한 가격을 옮겨 적었어요. 그새 바뀌었으면 고쳐 주세요.
              </p>
            )}
            <p id="price-help" className="converted">
              적은 가격이 거래한 때의 실제 가격과 많이 다르면, 그 거래는 순위에서 빠질 수 있어요.
            </p>
            {isUsd && dollar > 0 && (
              <p className="converted">
                {priceValue > 0 && `약 ${formatWon(perShare)}, `}
                {keptRate ? '적은 때' : '지금'} 환율 1달러 {formatRate(dollar)}
              </p>
            )}
          </div>

          <div className="field" data-guide-target="amount">
            <label htmlFor="amount">얼마어치 (원)</label>
            <input
              id="amount"
              className="line-input written"
              inputMode="numeric"
              autoComplete="off"
              placeholder={side === 'buy' ? '예: 100,000' : ''}
              value={withCommas(wonText)}
              aria-describedby="slip-problem"
              onChange={(event) => {
                setSize({ unit: 'won', text: digitsOf(event.target.value) })
              }}
            />
            <p className="converted shares">
              <label>
                <span className="visually-hidden">몇 주</span>
                <input
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0"
                  value={sharesText}
                  aria-describedby="slip-problem"
                  onChange={(event) => {
                    const text = event.target.value
                    setSize({ unit: 'shares', text: isUsd ? decimalOf(text, 8) : digitsOf(text) })
                  }}
                />
                주
              </label>
              {dollar > 0 && total > 0 && <span>약 {formatMoney(total / dollar, 'USD')}</span>}
            </p>
            <div className="portions">
              {side === 'buy' &&
                amounts.map(({ label, value }) => (
                  <button
                    key={label}
                    type="button"
                    aria-label={`${label}어치`}
                    disabled={value > cash}
                    onClick={() => {
                      setSize({ unit: 'won', text: String(value) })
                    }}
                  >
                    {label}
                  </button>
                ))}
              {side === 'sell' && (
                <button
                  type="button"
                  disabled={floorShares(shares / 2, symbol) === 0}
                  onClick={() => {
                    setSize({ unit: 'shares', text: String(floorShares(shares / 2, symbol)) })
                  }}
                >
                  절반
                </button>
              )}
              <button
                type="button"
                disabled={side === 'buy' ? cash === 0 : shares === 0}
                onClick={() => {
                  setSize(side === 'buy' ? { unit: 'won', text: String(cash) } : null)
                }}
              >
                전부
              </button>
            </div>
          </div>

          <fieldset className="field">
            <legend>언제</legend>
            <div className="choices tip-row">
              <label>
                <input type="radio" name="when" checked readOnly />
                <span>{editing ? formatTime(editing.at) : '지금'}</span>
              </label>
              <InfoTip label="지난 시각을 고를 수 없는 이유" trigger="지난 시각">
                사고판 시각은 언제나 지금이에요. <strong>지금 가격으로 적어야</strong> 나중에 그
                가격이 맞는지 확인할 수 있어서, 지난 시각은 고를 수 없어요.
              </InfoTip>
            </div>
          </fieldset>
        </>
      )}

      <fieldset className="field" data-guide-target="reason">
        <legend>왜 {side === 'buy' ? '샀나요' : '팔았나요'}?</legend>
        <div className="choices reasons">
          {reasons[editing && isMemoOnly ? editing.side : side].map((label) => (
            <label key={label}>
              <input
                type="radio"
                name="reason"
                checked={reason === label}
                onChange={() => {
                  setReason(label)
                }}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
        <textarea
          className="written"
          aria-label="더 적고 싶은 말"
          rows={2}
          maxLength={MEMO_MAX}
          value={memo}
          placeholder="더 적고 싶은 말"
          onChange={(event) => {
            setMemo(event.target.value)
          }}
        />
      </fieldset>

      {!isMemoOnly && (
        <>
          <p className="slip-total">
            <span>{side === 'buy' ? '낸 돈' : '받은 돈'}</span>
            <span className="written">{formatWon(total)}</span>
          </p>
          {gain && (
            <p className="slip-total slip-gain">
              <span>이렇게 팔면</span>
              <Change amount={formatSignedWon(gain.profit)} ratio={gain.ratio} />
            </p>
          )}
          <p id="slip-problem" className="slip-problem">
            {receipt ? '' : problem}
          </p>
        </>
      )}
      <button
        className="button"
        data-guide-target="write"
        type="submit"
        disabled={isBusy || (!isMemoOnly && problem !== '')}
      >
        {isBusy ? '적고 있어요' : editing ? '고쳐 적기' : `${verb}고 적기`}
      </button>
      <p className="slip-message" role="status">
        {receipt}
        {hasWritten && (
          <>
            {' '}
            <Link to="/journal">일지에서 보기</Link>
            {isNews && (
              <>
                {' '}
                크게 벌어 뉴스에 실렸어요. <Link to="/news">뉴스에서 보기</Link>
              </>
            )}
          </>
        )}
      </p>
      {editing && (
        <button className="text-button" type="button" onClick={onEdited}>
          그만두기
        </button>
      )}
    </form>
  )
}
