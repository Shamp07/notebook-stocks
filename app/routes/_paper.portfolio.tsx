import { useState } from 'react'
import { Link } from 'react-router'

import { Change } from '../components/Change'
import { PenCircle } from '../components/PenCircle'
import { formatShares, formatSignedWon, formatTime, formatWon } from '../lib/format'
import { hiddenMeta } from '../lib/seo'
import { useRate } from '../notebook/exchange'
import { noteGlance, printOf, useLooks } from '../notebook/looks'
import { PriceCheck } from '../notebook/PriceCheck'
import { drawnOf, standingOf } from '../notebook/profit'
import { type Holding, lastPriceOf, type Notebook, readLedger, wonOf } from '../notebook/records'
import { SinceBought } from '../notebook/SinceBought'
import { currencyOf, pathOf } from '../notebook/stocks'
import { nameOf, nowText, useMyId, useNotebook } from '../notebook/store'
import { ProfitChart, ProfitTable } from '../notebook/TradingViewChart'
import type { Route } from './+types/_paper.portfolio'

export const meta: Route.MetaFunction = () => hiddenMeta('내 주식')

/** 국내 주식이 산 가격보다 얼마나 올랐는지. 표에 나오지 않아 직접 확인한 가격으로 계산한다. */
function DomesticGain({ notebook, holding }: { notebook: Notebook; holding: Holding }) {
  const { symbol, quantity, cost, average } = holding
  const note = useLooks(useMyId()).prices[symbol]
  const last = lastPriceOf(notebook.records, symbol, note)
  // 산 가격밖에 모르면 손익도 아직 모른다.
  if (!last || (last !== note && last.price === Math.round(average))) {
    return <p>아직 지금 가격을 보지 않았어요.</p>
  }
  const profit = wonOf({ price: last.price, rate: 1, quantity }) - cost
  return (
    <>
      <Change amount={formatSignedWon(profit)} ratio={profit / cost} />
      <p>
        {formatTime(last.at.slice(0, 16))}에 {last === note ? '본' : '적은'} {formatWon(last.price)}{' '}
        기준
      </p>
    </>
  )
}

interface ItemProps {
  notebook: Notebook
  holding: Holding
  onCheck: () => void
}

function HoldingItem({ notebook, holding, onCheck }: ItemProps) {
  const { symbol, quantity, cost } = holding
  const isDomestic = currencyOf(symbol) === 'KRW'
  const name = nameOf(notebook, symbol)

  return (
    <li>
      <div>
        <Link to={pathOf(symbol)}>
          <strong>{name}</strong>
        </Link>
        <p>
          {formatShares(quantity)}주, {formatWon(cost)}에 삼
        </p>
        {isDomestic && <DomesticGain notebook={notebook} holding={holding} />}
      </div>
      <div className="holding-actions">
        {isDomestic && (
          <button
            className="peek"
            type="button"
            aria-label={`${name}, 얼마나 올랐을까?`}
            onClick={onCheck}
          >
            얼마나 올랐을까?
          </button>
        )}
        {/* 종목 쪽의 파는 쪽지로 가고, 가격 칸에 커서가 놓인다. */}
        <Link className="sell-link" to={`${pathOf(symbol)}?side=sell`} aria-label={`${name} 팔기`}>
          팔기
          <PenCircle />
        </Link>
      </div>
    </li>
  )
}

interface LiveProps {
  notebook: Notebook
  /** 표에 나오는 미국 주식 */
  drawn: Holding[]
  /** 미국 주식이 너무 많아 다 보여 주지 못하는지 */
  isCut: boolean
}

/** 적지 않아도 보이는 수익률. TradingView가 보여 주는 미국 주식만 나온다. */
function LiveProfit({ notebook, drawn, isCut }: LiveProps) {
  const today = useRate()
  const [isDrawing, setIsDrawing] = useState(false)
  const rate = today?.won ?? drawn[0]?.rate ?? 1

  return (
    <section className="live-profit" data-guide-target="gain">
      <h2>지금 수익률</h2>
      {today === undefined ? (
        // 환율을 불러오기 전에 그리면 곧바로 다시 그려야 한다.
        <div className="tv-chart table">
          <div className="tv-frame" />
        </div>
      ) : (
        <ProfitTable
          holdings={drawn}
          nameOf={(symbol) => nameOf(notebook, symbol)}
          rate={rate}
          label="종목마다 지금 수익률과 번 돈"
        >
          지금 팔면 산 돈보다 얼마나 버는지예요. <strong>−가 붙으면 손해</strong>예요. 환율이
          오르내린 만큼도 들어 있고, 15분쯤 늦은 시세예요.
          {isCut && ` 많이 산 ${String(drawn.length)}종목만 보여요.`}
        </ProfitTable>
      )}
      <button
        className="text-button"
        type="button"
        aria-expanded={isDrawing}
        onClick={() => {
          setIsDrawing(!isDrawing)
        }}
      >
        {isDrawing ? '그래프 접기' : '그래프로 보기'}
      </button>
      {isDrawing && (
        <ProfitChart holdings={drawn} rate={rate} label="지금 수익률 그래프">
          파란 숫자가 {drawn.length > 1 ? '모두 합친 ' : ''}수익률(%)이에요. 산 가격이 0이에요.
          주황색이나 보라색은 정규장이 아닐 때의 값이라 보지 않아도 돼요.
        </ProfitChart>
      )}
    </section>
  )
}

export default function Portfolio() {
  const notebook = useNotebook()
  const owner = useMyId()
  const looks = useLooks(owner)
  const dollar = useRate()?.won
  const { cash, holdings, closings } = readLedger(notebook)
  const profit = closings.reduce((sum, closing) => sum + closing.profit, 0)
  const sold = closings.reduce((sum, closing) => sum + closing.cost, 0)
  const standing = standingOf(holdings, notebook.records, looks, dollar)
  const drawn = drawnOf(holdings)
  const [only, second] = drawn
  const domestic = holdings.filter(({ symbol }) => currencyOf(symbol) === 'KRW')
  /** 지금 가격을 확인할 국내 종목 */
  const [checking, setChecking] = useState<string | null>(null)

  return (
    <>
      <h1>{notebook.name ? `${notebook.name}의 주식` : '내 주식'}</h1>

      <dl className="form-lines totals">
        <div>
          <dt>모두 합치면</dt>
          <dd>{formatWon(cash + standing.value)}</dd>
        </div>
        <SinceBought
          standing={standing}
          row={only && !second ? nameOf(notebook, only.symbol) : '모두 합치면'}
          isMixed={only !== undefined && domestic.length > 0}
          onWrite={(percent) => {
            noteGlance(owner, { percent, at: nowText(), holdings: printOf(holdings) })
          }}
        />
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
        <div className={only ? 'my-stocks with-table' : 'my-stocks'}>
          {only && (
            <LiveProfit
              notebook={notebook}
              drawn={drawn}
              isCut={holdings.length - domestic.length > drawn.length}
            />
          )}
          <section data-guide-target="holding">
            <h2>가지고 있는 주식</h2>
            <ul className="holdings">
              {holdings.map((holding) => (
                <HoldingItem
                  key={holding.symbol}
                  notebook={notebook}
                  holding={holding}
                  onCheck={() => {
                    setChecking(holding.symbol)
                  }}
                />
              ))}
            </ul>
            {domestic[0] && (
              <p className="footnote">
                {only ? '국내 주식은 표에 나오지 않아' : '국내 주식의 시세는 가져올 수 없어'} 직접
                본 가격으로 계산해요.{' '}
                {domestic.length > 1 && (
                  <button
                    className="text-button"
                    type="button"
                    onClick={() => {
                      setChecking(domestic[0]?.symbol ?? null)
                    }}
                  >
                    모두 이어서 맞추기
                  </button>
                )}
              </p>
            )}
          </section>
          {checking && (
            <PriceCheck
              notebook={notebook}
              holdings={domestic}
              first={checking}
              onClose={() => {
                setChecking(null)
              }}
            />
          )}
        </div>
      )}
    </>
  )
}
