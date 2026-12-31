import { useState } from 'react'
import { Link } from 'react-router'

import { Change } from '../components/Change'
import { PenCircle } from '../components/PenCircle'
import { formatMoney, formatShares, formatSignedWon, formatTime, formatWon } from '../lib/format'
import { useRate } from '../notebook/exchange'
import { PriceCheck } from '../notebook/PriceCheck'
import { drawnOf, standingOf, valueOf } from '../notebook/profit'
import { type Holding, lastPriceOf, type Notebook, readLedger, toMoney } from '../notebook/records'
import { currencyOf, pathOf } from '../notebook/stocks'
import { nameOf, useNotebook } from '../notebook/store'
import { SinceBought } from '../notebook/SinceBought'
import { ProfitChart } from '../notebook/TradingViewChart'
import { hiddenMeta } from '../lib/seo'
import type { Route } from './+types/_paper.portfolio'

export const meta: Route.MetaFunction = () => hiddenMeta('내 주식')

interface ItemProps {
  notebook: Notebook
  holding: Holding
  value: number
  /** 이 종목 하나만의 수익률을 적은 때. 여럿을 합친 것이면 없음 */
  glancedAt: string | null
  onCheck: () => void
}

function HoldingItem({ notebook, holding, value, glancedAt, onCheck }: ItemProps) {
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
        {glancedAt ? (
          <>
            <Change amount={formatSignedWon(value - cost)} ratio={value / cost - 1} />
            <p>{formatTime(glancedAt.slice(0, 16))}에 적은 수익률 기준</p>
          </>
        ) : last && isKnown ? (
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
  const drawn = drawnOf(holdings)
  const [first] = drawn
  if (!first) return null

  let subject = `미국 주식 ${String(drawn.length)}종목을 합친`
  if (drawn.length === 1) subject = `${nameOf(notebook, first.symbol)}의`
  else if (dollars.length > drawn.length) subject = `많이 산 ${subject}`

  return (
    <section className="live-profit" data-guide-target="gain">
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
          {subject} 수익률이에요. 산 가격이 0이고, 환율이 오르내린 만큼도 들어 있어요. 보라색
          ‘오버나잇’은 밤사이 값이라 보지 않아도 돼요. 15분쯤 늦을 수 있어요.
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
  const standing = standingOf(notebook, holdings, dollar)
  const [only, second] = drawnOf(holdings)
  const glanced = standing.percent !== null && !second ? only : undefined
  const domestic = holdings.filter(({ symbol }) => currencyOf(symbol) === 'KRW')
  /** 얼마나 올랐는지 볼 종목들과, 그중 처음 볼 것 */
  const [checking, setChecking] = useState<{ list: Holding[]; first: string } | null>(null)

  return (
    <>
      <h1>{notebook.name ? `${notebook.name}의 주식` : '내 주식'}</h1>

      <dl className="form-lines totals">
        <div>
          <dt>모두 합치면</dt>
          <dd>{formatWon(cash + standing.value)}</dd>
        </div>
        <SinceBought standing={standing} isMixed={only !== undefined && domestic.length > 0} />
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
      {domestic[0] && (
        <p className="totals-note">
          국내 주식은 마지막에 확인한 가격으로 계산했어요.{' '}
          <button
            className="text-button"
            type="button"
            onClick={() => {
              if (domestic[0]) setChecking({ list: domestic, first: domestic[0].symbol })
            }}
          >
            국내 주식 가격 맞추기
          </button>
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
                  value={
                    holding === glanced && standing.percent !== null
                      ? Math.round(holding.cost * (1 + standing.percent / 100))
                      : valueOf(notebook, holding, dollar)
                  }
                  glancedAt={holding === glanced ? standing.at : null}
                  onCheck={() => {
                    setChecking({ list: holdings, first: holding.symbol })
                  }}
                />
              ))}
            </ul>
          </section>
          {checking && (
            <PriceCheck
              notebook={notebook}
              holdings={holdings.filter(({ symbol }) =>
                checking.list.some((one) => one.symbol === symbol),
              )}
              first={checking.first}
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
