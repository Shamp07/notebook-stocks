import { Link } from 'react-router'

import { Change } from '../components/Change'
import { PenChart } from '../practice/PenChart'
import { INITIAL_CASH, priceOn, readLedger, totalAssets } from '../practice/engine'
import { formatNumber, formatPercent, formatSignedWon, formatWon } from '../lib/format'
import { useNotebook } from '../practice/store'
import { hiddenMeta } from '../lib/seo'
import type { Route } from './+types/practice.portfolio'

export const meta: Route.MetaFunction = () => hiddenMeta('내 주식 - 연습장')

const CHART_DAYS = 60

export default function Portfolio() {
  const notebook = useNotebook()
  const { seed, day, trades, name } = notebook
  const { cash, holdings } = readLedger(trades)
  const total = totalAssets(notebook)
  const profit = total - INITIAL_CASH

  const firstDay = Math.max(1, day - CHART_DAYS + 1)
  const history = Array.from({ length: day - firstDay + 1 }, (_, index) =>
    totalAssets(notebook, firstDay + index),
  )

  return (
    <>
      <h1>{name ? `${name}의 주식` : '내 주식'}</h1>

      <dl className="form-lines totals">
        <div>
          <dt>총자산</dt>
          <dd>{formatWon(total)}</dd>
        </div>
        <div>
          <dt>주식</dt>
          <dd>{formatWon(total - cash)}</dd>
        </div>
        <div>
          <dt>현금</dt>
          <dd>{formatWon(cash)}</dd>
        </div>
        <div>
          <dt>처음보다</dt>
          <dd>
            <Change amount={formatSignedWon(profit)} ratio={profit / INITIAL_CASH} />
          </dd>
        </div>
      </dl>

      {holdings.length === 0 ? (
        <div className="empty">
          <p className="written">가진 주식이 없다.</p>
          <Link className="button" to="/practice">
            연습 시세표에서 고르기
          </Link>
        </div>
      ) : (
        <table className="ledger">
          <thead>
            <tr>
              <th scope="col">종목</th>
              <th scope="col">평가 금액</th>
              <th scope="col">산 가격보다</th>
            </tr>
          </thead>
          <tbody>
            {holdings.map(({ stock, quantity, cost }) => {
              const value = priceOn(seed, stock, day) * quantity
              return (
                <tr key={stock.id}>
                  <th scope="row">
                    <Link className="row-link" to={`/practice/stocks/${stock.id}`}>
                      {stock.name}
                    </Link>
                    <small>
                      {formatNumber(quantity)}주, 평균 {formatWon(cost / quantity)}
                    </small>
                  </th>
                  <td className="written">{formatWon(value)}</td>
                  <td>
                    <Change ratio={value / cost - 1} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}

      {day > 1 && trades.length > 0 && (
        <section>
          <h2>총자산이 걸어온 길</h2>
          <PenChart
            values={history}
            labelOf={(index) => `${String(firstDay + index)}일째`}
            summary={`${String(firstDay)}일째부터 지금까지 ${formatPercent(total / (history[0] ?? total) - 1)}`}
          />
        </section>
      )}
    </>
  )
}
