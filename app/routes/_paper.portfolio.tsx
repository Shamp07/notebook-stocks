import { Link } from 'react-router'

import { Change } from '../components/Change'
import { formatMoney, formatShares, formatSignedWon, formatTime, formatWon } from '../lib/format'
import { formatRate, useRate } from '../notebook/exchange'
import { type Holding, lastPriceOf, type Notebook, readLedger, wonOf } from '../notebook/records'
import { currencyOf, pathOf } from '../notebook/stocks'
import { nameOf, useNotebook } from '../notebook/store'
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
  const currency = currencyOf(symbol)
  const name = nameOf(notebook, symbol)
  const last = lastPriceOf(notebook, symbol)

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
      {/* 종목 쪽의 파는 쪽지로 가고, 가격 칸에 커서가 놓인다. */}
      <Link className="sell-link" to={`${pathOf(symbol)}?side=sell`} aria-label={`${name} 팔기`}>
        팔기
        <svg viewBox="0 0 76 48" aria-hidden="true">
          <path d="M47 5C29 1 7 8 5 23c-2 14 15 21 34 20 20-1 34-9 33-22C71 9 53 3 31 6" />
        </svg>
      </Link>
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
            시세를 자동으로 가져오지 않아, 그 종목에 마지막으로 적은 가격으로 계산합니다.{' '}
            {dollar !== undefined &&
              holdings.some(({ symbol }) => currencyOf(symbol) === 'USD') &&
              `미국 주식은 지금 환율 1달러 ${formatRate(dollar)}으로 바꾸므로, 사고팔지 않아도 환율에 따라 손익이 바뀝니다.`}
          </p>
        </>
      )}
    </>
  )
}
