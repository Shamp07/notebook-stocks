import { type SyntheticEvent, useState } from 'react'
import { Link } from 'react-router'

import { Change } from '../components/Change'
import { formatMoney, formatNumber, formatSignedMoney, formatTime } from '../lib/format'
import { type Holding, lastPriceOf, type Notebook, readLedger, toMoney } from '../notebook/records'
import { type Currency, currencyOf, pathOf } from '../notebook/stocks'
import { nameOf, nowText, updateNotebook, useNotebook } from '../notebook/store'
import type { Route } from './+types/_paper.portfolio'

export const meta: Route.MetaFunction = () => [{ title: '내 주식 - 공책 주식' }]

const currencies: Currency[] = ['KRW', 'USD']

function HoldingItem({ notebook, holding }: { notebook: Notebook; holding: Holding }) {
  const { symbol, quantity, cost } = holding
  const [input, setInput] = useState('')
  const currency = currencyOf(symbol)
  const name = nameOf(notebook, symbol)
  const last = lastPriceOf(notebook, symbol)
  const price = Number(input)
  const isValid = Number.isFinite(price) && price > 0

  const handleSubmit = (event: SyntheticEvent) => {
    event.preventDefault()
    if (!isValid) return
    updateNotebook((current) => ({
      ...current,
      prices: { ...current.prices, [symbol]: { price: toMoney(price), at: nowText() } },
    }))
    setInput('')
  }

  return (
    <li>
      <div>
        <Link to={pathOf(symbol)}>
          <strong>{name}</strong>
        </Link>
        <p>
          {formatNumber(quantity)}주, 평균 {formatMoney(cost / quantity, currency)}
        </p>
      </div>
      {last && (
        <div>
          <Change
            amount={formatSignedMoney(last.price * quantity - cost, currency)}
            ratio={(last.price * quantity) / cost - 1}
          />
          <p>
            {formatTime(last.at)}에 적은 {formatMoney(last.price, currency)} 기준
          </p>
        </div>
      )}
      <form onSubmit={handleSubmit}>
        <input
          className="line-input written"
          inputMode="decimal"
          autoComplete="off"
          aria-label={`${name}의 지금 가격`}
          placeholder="지금 가격"
          value={input}
          onChange={(event) => {
            setInput(event.target.value.replace(/[^\d.]/g, '').slice(0, 10))
          }}
        />
        <button className="text-button" type="submit" disabled={!isValid}>
          적기
        </button>
        <Link className="sell-link" to={`${pathOf(symbol)}?side=sell`}>
          팔기
        </Link>
      </form>
    </li>
  )
}

export default function Portfolio() {
  const notebook = useNotebook()
  const { cash, holdings, closings } = readLedger(notebook.records)

  return (
    <>
      <h1>{notebook.name ? `${notebook.name}의 주식` : '내 주식'}</h1>

      <dl className="form-lines totals">
        {currencies.map((currency) => {
          const own = closings.filter(({ sell }) => currencyOf(sell.symbol) === currency)
          const profit = toMoney(own.reduce((sum, closing) => sum + closing.profit, 0))
          const cost = own.reduce((sum, closing) => sum + closing.cost, 0)
          const label = currency === 'KRW' ? '국내' : '미국'
          return [
            <div key={`${currency} cash`}>
              <dt>{label} 남은 돈</dt>
              <dd>{formatMoney(cash[currency], currency)}</dd>
            </div>,
            <div key={`${currency} profit`}>
              <dt>{label} 판 거래 손익</dt>
              <dd>
                <Change
                  amount={formatSignedMoney(profit, currency)}
                  ratio={cost ? profit / cost : 0}
                />
              </dd>
            </div>,
          ]
        })}
      </dl>

      {holdings.length === 0 ? (
        <div className="empty">
          <p className="written">가진 주식이 없다.</p>
          <Link className="button" to="/market">
            그래프 보러 가기
          </Link>
        </div>
      ) : (
        <>
          <h2>가지고 있는 주식</h2>
          <ul className="holdings">
            {holdings.map((holding) => (
              <HoldingItem key={holding.symbol} notebook={notebook} holding={holding} />
            ))}
          </ul>
          <p className="footnote">
            시세를 자동으로 가져오지 않습니다. 그래프에서 본 지금 가격을 적으면 그 가격으로 다시
            계산합니다.
          </p>
        </>
      )}
    </>
  )
}
