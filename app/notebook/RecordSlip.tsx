import { type SyntheticEvent, useState } from 'react'
import { Link } from 'react-router'

import { formatMoney, formatNumber, formatSignedMoney } from '../lib/format'
import {
  availableCash,
  availableShares,
  lastPriceOf,
  MEMO_MAX,
  type Notebook,
  readLedger,
  reasons,
  type Side,
  toMoney,
  type TradeRecord,
  writeRecord,
} from './records'
import { currencyOf } from './stocks'
import { nowText, updateNotebook } from './store'

const amounts = {
  KRW: [
    { label: '10만 원', value: 100_000 },
    { label: '50만 원', value: 500_000 },
    { label: '100만 원', value: 1_000_000 },
  ],
  USD: [
    { label: '$100', value: 100 },
    { label: '$500', value: 500 },
    { label: '$1,000', value: 1_000 },
  ],
}

interface Props {
  notebook: Notebook
  symbol: string
  /** 처음에 고를 쪽 */
  initialSide: Side
  /** 고칠 기록. 없으면 새로 적는다. */
  editing?: TradeRecord | undefined
  onEdited: () => void
}

export function RecordSlip({ notebook, symbol, initialSide, editing, onEdited }: Props) {
  const currency = currencyOf(symbol)
  // 고칠 때는 그 기록이 없던 것으로 보고 남은 돈과 주식을 센다.
  const others = notebook.records.filter((record) => record.id !== editing?.id)

  const [side, setSide] = useState<Side>(editing?.side ?? initialSide)
  /** null이면 적는 순간의 시각 */
  const [pastAt, setPastAt] = useState<string | null>(editing?.at ?? null)
  const [price, setPrice] = useState(editing ? String(editing.price) : '')
  /** null이면 사기는 1주, 팔기는 전부 */
  const [quantityText, setQuantityText] = useState<string | null>(
    editing ? String(editing.quantity) : null,
  )
  const [reason, setReason] = useState(editing?.reason ?? '')
  const [memo, setMemo] = useState(editing?.memo ?? '')
  const [receipt, setReceipt] = useState('')

  const now = nowText()
  const at = pastAt ?? now
  const priceValue = Number(price)
  const hasPrice = Number.isFinite(priceValue) && priceValue > 0
  const shares = availableShares(others, symbol, at)
  const cash = availableCash(others, currency, at)
  const affordable = hasPrice ? Math.floor(cash / priceValue + 1e-9) : 0
  const max = side === 'buy' ? affordable : shares
  const quantity = quantityText === null ? (side === 'buy' ? 1 : shares) : Number(quantityText)
  const last = lastPriceOf(notebook, symbol)

  let problem = ''
  if (pastAt === '') problem = '언제인지 골라 주세요.'
  else if (at > now) problem = '아직 오지 않은 시각이에요.'
  else if (side === 'sell' && shares === 0) problem = '그때 가진 주식이 없어요.'
  else if (!hasPrice) problem = '그래프에서 본 가격을 적어 주세요.'
  else if (max === 0) problem = `현금이 ${formatMoney(cash, currency)}이라 한 주도 살 수 없어요.`
  else if (quantity > max)
    problem = `최대 ${formatNumber(max)}주까지 ${side === 'buy' ? '살' : '팔'} 수 있어요.`
  else if (quantity < 1) problem = '몇 주인지 적어 주세요.'

  const verb = side === 'buy' ? '샀다' : '팔았다'

  const handleSubmit = (event: SyntheticEvent) => {
    event.preventDefault()
    if (problem) return
    const draft = {
      symbol,
      side,
      at: pastAt ?? nowText(),
      price: toMoney(priceValue),
      quantity,
      reason,
      memo,
    }
    const next = writeRecord(notebook, draft, editing?.id)
    if (!next) {
      setReceipt('이 기록 뒤에 적은 거래와 맞지 않아요. 수량이나 시각을 확인해 주세요.')
      return
    }
    updateNotebook(() => next)
    if (editing) {
      onEdited()
      return
    }

    const id = next.records.at(-1)?.id
    const profit = readLedger(next.records)
      .closings.filter(({ sell }) => sell.id === id)
      .reduce((sum, closing) => sum + closing.profit, 0)
    setReceipt(
      side === 'buy'
        ? `${formatNumber(quantity)}주 샀다고 적었어요.`
        : `${formatSignedMoney(profit, currency)}으로 끝났어요.`,
    )
    setPastAt(null)
    setPrice('')
    setQuantityText(null)
    setReason('')
    setMemo('')
  }

  return (
    <form
      className={`slip ${side}`}
      onSubmit={handleSubmit}
      onChange={() => {
        setReceipt('')
      }}
    >
      <h2>{editing ? '기록 고치기' : '매매 쪽지'}</h2>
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
                if (!editing) setQuantityText(null)
              }}
            />
            <span>{value === 'buy' ? '샀다' : '팔았다'}</span>
          </label>
        ))}
      </fieldset>

      <div className="field">
        <label htmlFor="price">얼마에 ({currency === 'KRW' ? '원' : '달러'})</label>
        <input
          id="price"
          className="line-input written"
          inputMode="decimal"
          autoComplete="off"
          placeholder={last ? `지난번 ${formatMoney(last.price, currency)}` : '그래프에서 본 가격'}
          value={price}
          aria-describedby="slip-problem"
          onChange={(event) => {
            const text = event.target.value
            setPrice(
              currency === 'KRW'
                ? text.replace(/\D/g, '').slice(0, 9)
                : (/^\d{0,7}(?:\.\d{0,2})?/.exec(text.replace(/[^\d.]/g, ''))?.[0] ?? ''),
            )
          }}
        />
      </div>

      <div className="field">
        <label htmlFor="quantity">몇 주</label>
        <input
          id="quantity"
          className="line-input written"
          inputMode="numeric"
          autoComplete="off"
          value={quantityText ?? String(quantity)}
          aria-describedby="slip-problem"
          onChange={(event) => {
            setQuantityText(event.target.value.replace(/\D/g, '').slice(0, 7))
          }}
        />
        <div className="portions">
          {side === 'buy' &&
            amounts[currency].map(({ label, value }) => (
              <button
                key={label}
                type="button"
                aria-label={`${label}어치`}
                disabled={!hasPrice || value < priceValue || value > cash}
                onClick={() => {
                  setQuantityText(String(Math.floor(value / priceValue + 1e-9)))
                }}
              >
                {label}
              </button>
            ))}
          {side === 'sell' && (
            <button
              type="button"
              disabled={max < 2}
              onClick={() => {
                setQuantityText(String(Math.floor(max / 2)))
              }}
            >
              절반
            </button>
          )}
          <button
            type="button"
            disabled={max === 0}
            onClick={() => {
              setQuantityText(String(max))
            }}
          >
            전부
          </button>
        </div>
      </div>

      <fieldset className="field">
        <legend>언제</legend>
        <div className="choices">
          <label>
            <input
              type="radio"
              name="when"
              checked={pastAt === null}
              onChange={() => {
                setPastAt(null)
              }}
            />
            <span>지금</span>
          </label>
          <label>
            <input
              type="radio"
              name="when"
              checked={pastAt !== null}
              onChange={() => {
                setPastAt(now)
              }}
            />
            <span>지난 시각</span>
          </label>
        </div>
        {pastAt !== null && (
          <input
            className="line-input"
            type="datetime-local"
            aria-label="사고판 시각"
            max={now}
            value={pastAt}
            onChange={(event) => {
              setPastAt(event.target.value.slice(0, 16))
            }}
          />
        )}
      </fieldset>

      <fieldset className="field">
        <legend>왜 {side === 'buy' ? '샀나요' : '팔았나요'}?</legend>
        <div className="choices reasons">
          {reasons[side].map((label) => (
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

      <p className="slip-total">
        <span>{side === 'buy' ? '낸 돈' : '받은 돈'}</span>
        <span className="written">
          {formatMoney(hasPrice ? toMoney(priceValue * quantity) : 0, currency)}
        </span>
      </p>
      <p id="slip-problem" className="slip-problem">
        {receipt ? '' : problem}
      </p>
      <button className="button" type="submit" disabled={problem !== ''}>
        {editing ? '고쳐 적기' : `${verb}고 적기`}
      </button>
      <p className="slip-message" role="status">
        {receipt}
        {receipt && !editing && (
          <>
            {' '}
            <Link to="/journal">일지에서 보기</Link>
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
