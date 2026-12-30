import { type SyntheticEvent, useState } from 'react'
import { Link } from 'react-router'

import {
  maxQuantity,
  MEMO_MAX,
  type Notebook,
  placeOrder,
  priceOn,
  type Side,
  type Stock,
} from './engine'
import { formatNumber, formatWon } from '../lib/format'
import { updateNotebook } from './store'

const portions = [
  { label: '10%', ratio: 0.1 },
  { label: '절반', ratio: 0.5 },
  { label: '전부', ratio: 1 },
]

interface Props {
  notebook: Notebook
  stock: Stock
}

export function PracticeOrderSlip({ notebook, stock }: Props) {
  const [side, setSide] = useState<Side>('buy')
  const [input, setInput] = useState('1')
  const [memo, setMemo] = useState('')
  const [receipt, setReceipt] = useState({ day: 0, text: '' })

  const verb = side === 'buy' ? '사기' : '팔기'
  const message = receipt.day === notebook.day ? receipt.text : ''
  const price = priceOn(notebook.seed, stock, notebook.day)
  const max = maxQuantity(notebook, stock, side)
  const quantity = Number(input)
  const isValid = quantity >= 1 && quantity <= max

  let problem = ''
  if (max === 0) {
    problem = side === 'buy' ? '현금이 모자라 한 주도 살 수 없어요.' : '아직 가진 주식이 없어요.'
  } else if (quantity > max) {
    problem = `최대 ${formatNumber(max)}주까지 ${side === 'buy' ? '살' : '팔'} 수 있어요.`
  } else if (quantity < 1) {
    problem = '몇 주인지 적어 주세요.'
  }

  const setQuantity = (value: number) => {
    setInput(String(Math.max(1, value)))
    setReceipt({ day: 0, text: '' })
  }

  const handleSubmit = (event: SyntheticEvent) => {
    event.preventDefault()
    if (!isValid) return
    updateNotebook((current) => placeOrder(current, stock, side, quantity, memo))
    setReceipt({
      day: notebook.day,
      text: `${formatNumber(quantity)}주를 ${side === 'buy' ? '샀어요' : '팔았어요'}.`,
    })
    setInput('1')
    setMemo('')
  }

  return (
    <form className={`slip ${side}`} onSubmit={handleSubmit}>
      <h2>주문 쪽지</h2>
      <fieldset className="choices sides">
        <legend className="visually-hidden">사기 또는 팔기</legend>
        {(['buy', 'sell'] as const).map((value) => (
          <label key={value} className={value}>
            <input
              type="radio"
              name="side"
              checked={side === value}
              onChange={() => {
                setSide(value)
                setReceipt({ day: 0, text: '' })
              }}
            />
            <span>{value === 'buy' ? '사기' : '팔기'}</span>
          </label>
        ))}
      </fieldset>

      <div className="field">
        <label htmlFor="quantity">몇 주</label>
        <div className="quantity">
          <button
            type="button"
            aria-label="한 주 빼기"
            disabled={quantity <= 1}
            onClick={() => {
              setQuantity(quantity - 1)
            }}
          >
            −
          </button>
          <input
            id="quantity"
            className="written"
            inputMode="numeric"
            autoComplete="off"
            value={input}
            aria-describedby="order-problem"
            onChange={(event) => {
              setInput(event.target.value.replace(/\D/g, '').slice(0, 7))
              setReceipt({ day: 0, text: '' })
            }}
          />
          <button
            type="button"
            aria-label="한 주 더하기"
            disabled={quantity >= max}
            onClick={() => {
              setQuantity(quantity + 1)
            }}
          >
            +
          </button>
        </div>
        <div className="portions">
          {portions.map(({ label, ratio }) => (
            <button
              key={label}
              type="button"
              disabled={max === 0}
              onClick={() => {
                setQuantity(Math.floor(max * ratio))
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <p className="slip-total">
        <span>{side === 'buy' ? '낼 돈' : '받을 돈'}</span>
        <span className="written">{formatWon(price * quantity)}</span>
      </p>

      <div className="field">
        <label htmlFor="memo">왜 {side === 'buy' ? '사나요' : '파나요'}?</label>
        <textarea
          id="memo"
          className="written"
          rows={3}
          maxLength={MEMO_MAX}
          value={memo}
          placeholder="나중에 일지에서 다시 읽어요"
          onChange={(event) => {
            setMemo(event.target.value)
          }}
        />
      </div>

      <p id="order-problem" className="slip-problem">
        {message ? '' : problem}
      </p>
      <button className="button" type="submit" disabled={!isValid}>
        {isValid ? `${formatNumber(quantity)}주 ${verb}` : verb}
      </button>
      <p className="slip-message" role="status">
        {message && (
          <>
            {message} <Link to="/practice/journal">일지에서 보기</Link>
          </>
        )}
      </p>
    </form>
  )
}
