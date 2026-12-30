import { data, Link, useNavigate, useSearchParams } from 'react-router'

import { Change } from '../components/Change'
import { formatMoney, formatNumber, formatSignedMoney, formatTime } from '../lib/format'
import { lastPriceOf, readLedger, sortRecords } from '../notebook/records'
import { RecordSlip } from '../notebook/RecordSlip'
import { codeOf, currencyOf, symbolFromPath } from '../notebook/stocks'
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
  const holding = readLedger(notebook.records).holdings.find((item) => item.symbol === symbol)
  const last = lastPriceOf(notebook, symbol)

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
                  <dd>{formatNumber(holding.quantity)}주</dd>
                </div>
                <div>
                  <dt>평균 산 가격</dt>
                  <dd>{formatMoney(holding.cost / holding.quantity, currency)}</dd>
                </div>
                <div>
                  <dt>마지막에 적은 {formatMoney(last.price, currency)}이면</dt>
                  <dd>
                    <Change
                      amount={formatSignedMoney(
                        last.price * holding.quantity - holding.cost,
                        currency,
                      )}
                      ratio={(last.price * holding.quantity) / holding.cost - 1}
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
                      {formatNumber(record.quantity)}주를 {formatMoney(record.price, currency)}에{' '}
                      <strong className={`pen ${record.side === 'buy' ? 'up' : 'down'}`}>
                        {record.side === 'buy' ? '샀다' : '팔았다'}
                      </strong>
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
