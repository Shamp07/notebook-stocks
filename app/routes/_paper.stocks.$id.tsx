import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'

import { LostPage } from '../components/LostPage'
import { Change } from '../components/Change'
import { formatMoney, formatShares, formatSignedWon, formatTime } from '../lib/format'
import { hiddenMeta, pageMeta, SITE } from '../lib/seo'
import { useIsHydrated } from '../lib/useIsHydrated'
import { useRate } from '../notebook/exchange'
import { useLooks } from '../notebook/looks'
import { lastPriceOf, readLedger, sortRecords, wonOf } from '../notebook/records'
import { RecordSlip } from '../notebook/RecordSlip'
import { codeOf, currencyOf, defaultStocks, pathOf, symbolFromPath } from '../notebook/stocks'
import { TradeText } from '../notebook/TradeText'
import { nameOf, useMyId, useNotebook } from '../notebook/store'
import { StockChart } from '../notebook/StockChart'
import type { Route } from './+types/_paper.stocks.$id'

const isDefault = (symbol: string): boolean =>
  defaultStocks.some((stock) => stock.symbol === symbol)

export const meta: Route.MetaFunction = ({ params }) => {
  const symbol = symbolFromPath(params.id)
  const stock = defaultStocks.find((one) => one.symbol === symbol)
  // 직접 추가한 종목은 그 사람이 부르는 이름을 화면에서 제목으로 쓴다.
  if (!stock) return hiddenMeta(symbol ? undefined : '없는 쪽')

  const path = pathOf(stock.symbol)
  const label = `${stock.name}(${codeOf(stock.symbol)})`
  return [
    ...pageMeta({
      title: `${label} 모의투자 - 공책 주식`,
      description: `${label} 주식을 가상의 돈으로 사고파는 연습을 해 보세요. 실제 그래프를 보고 산 가격과 이유를 적으면 수량과 손익을 계산해 줍니다. 회원가입 없이 무료입니다.`,
      path,
    }),
    {
      'script:ld+json': {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: '종목', item: `${SITE}/market` },
          { '@type': 'ListItem', position: 2, name: stock.name, item: `${SITE}${path}` },
        ],
      },
    },
  ]
}

export default function StockPage({ params }: Route.ComponentProps) {
  const symbol = symbolFromPath(params.id)
  return symbol ? <Stock symbol={symbol} /> : <LostPage isMissing />
}

function Stock({ symbol }: { symbol: string }) {
  const notebook = useNotebook()
  const navigate = useNavigate()
  const isHydrated = useIsHydrated()
  const [search] = useSearchParams()
  const carried: unknown = useLocation().state
  const params = isHydrated ? search : new URLSearchParams()

  const name = nameOf(notebook, symbol)
  const currency = currencyOf(symbol)
  const own = sortRecords(notebook.records.filter((record) => record.symbol === symbol))
  const editing = own.find((record) => String(record.id) === params.get('edit'))
  const side = params.get('side') === 'sell' ? 'sell' : 'buy'
  const holding = readLedger(notebook).holdings.find((item) => item.symbol === symbol)
  const last = lastPriceOf(notebook.records, symbol, useLooks(useMyId()).prices[symbol])
  const today = useRate()
  const rate = currency === 'USD' ? (today?.won ?? holding?.rate ?? 1) : 1
  const value = holding && last ? wonOf({ price: last.price, rate, quantity: holding.quantity }) : 0

  return (
    <>
      {!isDefault(symbol) && <title>{`${name} - 공책 주식`}</title>}
      <Link className="back" to="/market">
        ← 종목
      </Link>
      <h1>
        {name} <small className="stock-code">{codeOf(symbol)}</small>
      </h1>

      <div className="stock-body with-slip">
        <div data-guide-target="chart">
          <StockChart symbol={symbol} name={name} />
        </div>
        <RecordSlip
          key={`${symbol} ${side} ${String(editing?.id)}`}
          notebook={notebook}
          symbol={symbol}
          initialSide={side}
          brought={side === 'sell' ? carried : null}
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
                  <dd>{formatMoney(holding.average, currency)}</dd>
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
            <section data-guide-target="written">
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
