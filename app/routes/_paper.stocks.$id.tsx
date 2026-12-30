import { data, Link, useNavigate, useSearchParams } from 'react-router'

import { Change } from '../components/Change'
import { formatMoney, formatShares, formatSignedWon, formatTime, formatWon } from '../lib/format'
import { useRate } from '../notebook/exchange'
import { lastPriceOf, readLedger, sortRecords, wonOf } from '../notebook/records'
import { RecordSlip } from '../notebook/RecordSlip'
import { codeOf, currencyOf, symbolFromPath } from '../notebook/stocks'
import { TradeText } from '../notebook/TradeText'
import { nameOf, useNotebook } from '../notebook/store'
import { StockChart } from '../notebook/StockChart'
import type { Route } from './+types/_paper.stocks.$id'

export function clientLoader({ params }: Route.ClientLoaderArgs) {
  const symbol = symbolFromPath(params.id)
  // eslint-disable-next-line typescript/only-throw-error -- React Router가 404 화면을 띄우는 방식
  if (!symbol) throw data(null, { status: 404 })
  return { symbol }
}

export default function StockPage({ loaderData }: Route.ComponentProps) {
  const { symbol } = loaderData
  const notebook = useNotebook()
  const navigate = useNavigate()
  const [params] = useSearchParams()

  const name = nameOf(notebook, symbol)
  const currency = currencyOf(symbol)
  const own = sortRecords(notebook.records.filter((record) => record.symbol === symbol))
  const editing = own.find((record) => String(record.id) === params.get('edit'))
  const side = params.get('side') === 'sell' ? 'sell' : 'buy'
  const holding = readLedger(notebook).holdings.find((item) => item.symbol === symbol)
  const last = lastPriceOf(notebook, symbol)
  const today = useRate()
  const rate = currency === 'USD' ? (today?.won ?? holding?.rate ?? 1) : 1
  const value = holding && last ? wonOf({ price: last.price, rate, quantity: holding.quantity }) : 0

  return (
    <>
      <title>{`${name} - 공책 주식`}</title>
      <Link className="back" to="/market">
        ← 종목
      </Link>
      <h1>
        {name} <small className="stock-code">{codeOf(symbol)}</small>
      </h1>

      <div className="stock-body with-slip">
        <StockChart symbol={symbol} name={name} />
        <RecordSlip
          key={`${symbol} ${side} ${String(editing?.id)}`}
          notebook={notebook}
          symbol={symbol}
          initialSide={side}
          editing={editing}
          onEdited={() => {
            void navigate('/journal')
          }}
        />
        <div>
          {holding && last && (
            <section>
              <h2>내가 가진 {name}</h2>
              <dl className="form-lines">
                <div>
                  <dt>수량</dt>
                  <dd>{formatShares(holding.quantity)}주</dd>
                </div>
                <div>
                  <dt>평균 산 가격</dt>
                  <dd>{formatWon(holding.cost / holding.quantity)}</dd>
                </div>
                <div>
                  <dt>마지막에 적은 {formatMoney(last.price, currency)}이면</dt>
                  <dd>
                    <Change
                      amount={formatSignedWon(value - holding.cost)}
                      ratio={value / holding.cost - 1}
                    />
                  </dd>
                </div>
              </dl>
            </section>
          )}

          {own.length > 0 && (
            <section>
              <h2>여기에 적은 거래</h2>
              <ul className="own-records">
                {own.toReversed().map((record) => (
                  <li key={record.id}>
                    <span>{formatTime(record.at)}</span>
                    <span>
                      <TradeText record={record} />
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </>
  )
}
