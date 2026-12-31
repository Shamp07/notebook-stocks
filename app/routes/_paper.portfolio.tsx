import { type SyntheticEvent, useState } from 'react'
import { Link } from 'react-router'

import { Change } from '../components/Change'
import { formatMoney, formatShares, formatSignedWon, formatTime, formatWon } from '../lib/format'
import { useRate } from '../notebook/exchange'
import { type Holding, lastPriceOf, type Notebook, readLedger, wonOf } from '../notebook/records'
import { currencyOf, pathOf } from '../notebook/stocks'
import { nameOf, send, useNotebook } from '../notebook/store'
import { hiddenMeta } from '../lib/seo'
import type { Route } from './+types/_paper.portfolio'

export const meta: Route.MetaFunction = () => hiddenMeta('내 주식')

/** 마지막에 적은 가격과 지금 환율로 본 원 가치 */
function valueOf(notebook: Notebook, holding: Holding, dollar: number | undefined): number {
  const { symbol, quantity, cost } = holding
  const last = lastPriceOf(notebook, symbol)
  if (!last) return cost
  const rate = currencyOf(symbol) === 'USD' ? (dollar ?? holding.rate) : 1
  return wonOf({ price: last.price, rate, quantity })
}

interface ItemProps {
  notebook: Notebook
  holding: Holding
  value: number
}

function HoldingItem({ notebook, holding, value }: ItemProps) {
  const { symbol, quantity, cost } = holding
  const [input, setInput] = useState('')
  const [problem, setProblem] = useState('')
  const currency = currencyOf(symbol)
  const name = nameOf(notebook, symbol)
  const last = lastPriceOf(notebook, symbol)
  const price = Number(input)
  const isValid = Number.isFinite(price) && price > 0

  const save = async () => {
    const reply = await send({ type: 'price', symbol, price })
    if ('problem' in reply) setProblem(reply.problem)
    else {
      setProblem('')
      setInput('')
    }
  }

  const handleSubmit = (event: SyntheticEvent) => {
    event.preventDefault()
    if (!isValid) return
    void save()
  }

  return (
    <li>
      <div>
        <Link to={pathOf(symbol)}>
          <strong>{name}</strong>
        </Link>
        <p>
          {formatShares(quantity)}주, {formatWon(cost)}에 삼
        </p>
      </div>
      {last && (
        <div>
          <Change amount={formatSignedWon(value - cost)} ratio={value / cost - 1} />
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
          aria-label={`${name} 1주의 지금 가격 (${currency === 'USD' ? '달러' : '원'})`}
          placeholder={currency === 'USD' ? '1주에 몇 달러' : '1주에 얼마'}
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
      {problem && <p role="status">{problem}</p>}
    </li>
  )
}

export default function Portfolio() {
  const notebook = useNotebook()
  const { cash, holdings, closings } = readLedger(notebook)
  const dollar = useRate()?.won
  const profit = closings.reduce((sum, closing) => sum + closing.profit, 0)
  const sold = closings.reduce((sum, closing) => sum + closing.cost, 0)
  const stocks = holdings.reduce((sum, item) => sum + valueOf(notebook, item, dollar), 0)
  const total = cash + stocks

  return (
    <>
      <h1>{notebook.name ? `${notebook.name}의 주식` : '내 주식'}</h1>

      <dl className="form-lines totals">
        <div>
          <dt>모두 합치면</dt>
          <dd>{formatWon(total)}</dd>
        </div>
        <div>
          <dt>처음보다</dt>
          <dd>
            <Change
              amount={formatSignedWon(total - notebook.start)}
              ratio={total / notebook.start - 1}
            />
          </dd>
        </div>
        <div>
          <dt>지갑</dt>
          <dd>{formatWon(cash)}</dd>
        </div>
        <div>
          <dt>판 거래 손익</dt>
          <dd>
            <Change amount={formatSignedWon(profit)} ratio={sold > 0 ? profit / sold : 0} />
          </dd>
        </div>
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
          <section data-guide-target="holding">
            <h2>가지고 있는 주식</h2>
            <ul className="holdings">
              {holdings.map((holding) => (
                <HoldingItem
                  key={holding.symbol}
                  notebook={notebook}
                  holding={holding}
                  value={valueOf(notebook, holding, dollar)}
                />
              ))}
            </ul>
          </section>
          <p className="footnote">
            시세를 자동으로 가져오지 않습니다. 그래프에서 본 지금 가격을 적으면 그 가격으로 다시
            계산합니다. 미국 주식의 손익에는 환율이 오르내린 만큼도 들어갑니다.
          </p>
        </>
      )}
    </>
  )
}
