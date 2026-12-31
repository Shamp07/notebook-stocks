import { useState } from 'react'
import { Link } from 'react-router'

import { Change } from '../components/Change'
import { PenCircle } from '../components/PenCircle'
import { formatMoney, formatShares, formatSignedWon, formatTime, formatWon } from '../lib/format'
import { useRate } from '../notebook/exchange'
import { PriceCheck } from '../notebook/PriceCheck'
import { FORMULA_MAX } from '../notebook/profit'
import {
  type Holding,
  lastPriceOf,
  type Notebook,
  readLedger,
  toMoney,
  wonOf,
} from '../notebook/records'
import { currencyOf, pathOf } from '../notebook/stocks'
import { nameOf, useNotebook } from '../notebook/store'
import { ProfitChart } from '../notebook/TradingViewChart'
import { hiddenMeta } from '../lib/seo'
import type { Route } from './+types/_paper.portfolio'

export const meta: Route.MetaFunction = () => hiddenMeta('내 주식')

/** 마지막에 적거나 확인한 가격과 지금 환율로 본 원 가치 */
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
  onCheck: () => void
}

function HoldingItem({ notebook, holding, value, onCheck }: ItemProps) {
  const { symbol, quantity, cost, average } = holding
  const currency = currencyOf(symbol)
  const name = nameOf(notebook, symbol)
  const last = lastPriceOf(notebook, symbol)
  const isChecked = last !== null && last === notebook.prices[symbol]
  // 산 가격밖에 모르면 손익이 아니라 환율이 움직인 만큼일 뿐이다.
  const isKnown = isChecked || (last !== null && last.price !== toMoney(average))
  const byRate = value - cost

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
      <div>
        {last && isKnown ? (
          <>
            <Change amount={formatSignedWon(value - cost)} ratio={value / cost - 1} />
            <p>
              {formatTime(last.at.slice(0, 16))}에 {isChecked ? '본' : '적은'}{' '}
              {formatMoney(last.price, currency)} 기준
            </p>
          </>
        ) : (
          <p>
            아직 지금 가격을 보지 않았어요.
            {byRate !== 0 && (
              <>
                <br />
                환율로만 {formatSignedWon(byRate)}
              </>
            )}
          </p>
        )}
      </div>
      <div className="holding-actions">
        <button
          className="peek"
          type="button"
          aria-label={`${name}, 얼마나 올랐을까?`}
          onClick={onCheck}
        >
          얼마나 올랐을까?
        </button>
        {/* 종목 쪽의 파는 쪽지로 가고, 가격 칸에 커서가 놓인다. */}
        <Link className="sell-link" to={`${pathOf(symbol)}?side=sell`} aria-label={`${name} 팔기`}>
          팔기
          <PenCircle />
        </Link>
      </div>
    </li>
  )
}

/** 적지 않아도 보이는 수익률. TradingView 위젯이 보여 주는 미국 주식만 하나로 합쳐 그린다. */
function LiveProfit({ notebook, holdings }: { notebook: Notebook; holdings: Holding[] }) {
  const today = useRate()
  const dollars = holdings.filter(({ symbol }) => currencyOf(symbol) === 'USD')
  const drawn = dollars.toSorted((a, b) => b.cost - a.cost).slice(0, FORMULA_MAX)
  const [first] = drawn
  if (!first) return null

  let subject = `미국 주식 ${String(drawn.length)}종목을 합친`
  if (drawn.length === 1) subject = `${nameOf(notebook, first.symbol)}의`
  else if (dollars.length > drawn.length) subject = `많이 산 ${subject}`

  return (
    <section className="live-profit">
      <h2>지금 수익률 (%)</h2>
      {/* 위젯의 숫자에는 %를 붙일 수 없어, 같은 모양으로 읽는 법을 보여 준다. */}
      <p className="profit-key">
        <strong>파란 숫자에 %를 붙여 읽어요.</strong>
        <span>
          예: <b>−1.54</b> 1.54% <strong className="down">손해</strong>
        </span>
        <span>
          <b>1.54</b> 1.54% <strong className="up">이익</strong>
        </span>
      </p>
      {today === undefined ? (
        // 환율을 불러오기 전에 그리면 곧바로 다시 그려야 한다.
        <div className="tv-chart profit">
          <div className="tv-frame" />
        </div>
      ) : (
        <ProfitChart
          holdings={drawn}
          rate={today?.won ?? first.rate}
          label={`${subject} 지금 수익률`}
        >
          {subject} 수익률이에요. 산 가격이 0이고, 환율이 오르내린 만큼도 들어 있어요. 보라색은
          정규장이 아닌 때의 값이에요. 15분쯤 늦을 수 있어요.
          {holdings.length > dollars.length && ' 국내 주식은 들어 있지 않아요.'}
        </ProfitChart>
      )}
    </section>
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
  /** 얼마나 올랐는지 보려고 고른 종목 */
  const [checking, setChecking] = useState<string | null>(null)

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
      {holdings.length > 0 && (
        <p className="totals-note">
          가진 주식은 마지막에 확인한 가격과 지금 환율로 계산했어요.{' '}
          {holdings.length > 1 && (
            <button
              className="text-button"
              type="button"
              onClick={() => {
                setChecking(holdings[0]?.symbol ?? null)
              }}
            >
              지금 가격으로 모두 맞추기
            </button>
          )}
        </p>
      )}

      {holdings.length === 0 ? (
        <div className="empty">
          <p className="written">가진 주식이 없다.</p>
          <Link className="button" to="/market">
            그래프 보러 가기
          </Link>
        </div>
      ) : (
        <>
          <LiveProfit notebook={notebook} holdings={holdings} />
          <section data-guide-target="holding">
            <h2>가지고 있는 주식</h2>
            <ul className="holdings">
              {holdings.map((holding) => (
                <HoldingItem
                  key={holding.symbol}
                  notebook={notebook}
                  holding={holding}
                  value={valueOf(notebook, holding, dollar)}
                  onCheck={() => {
                    setChecking(holding.symbol)
                  }}
                />
              ))}
            </ul>
          </section>
          {checking && (
            <PriceCheck
              notebook={notebook}
              holdings={holdings}
              first={checking}
              onClose={() => {
                setChecking(null)
              }}
            />
          )}
        </>
      )}
    </>
  )
}
