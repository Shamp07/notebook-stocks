import { useState } from 'react'
import { data, Link } from 'react-router'

import { Change } from '../components/Change'
import { PracticeOrderSlip } from '../practice/PracticeOrderSlip'
import { type ChartNote, PenChart } from '../practice/PenChart'
import { changeOn, findStock, HISTORY_DAYS, pricesUntil, readLedger } from '../practice/engine'
import { formatNumber, formatPercent, formatSignedWon, formatWon } from '../lib/format'
import { useNotebook } from '../practice/store'
import { hiddenMeta } from '../lib/seo'
import type { Route } from './+types/practice.stocks.$id'

export function clientLoader({ params }: Route.ClientLoaderArgs) {
  const stock = findStock(params.id)
  // eslint-disable-next-line typescript/only-throw-error -- React Router가 404 화면을 띄우는 방식
  if (!stock) throw data(null, { status: 404 })
  return { stock }
}

export const meta: Route.MetaFunction = ({ params }) =>
  hiddenMeta(`${findStock(params.id)?.name ?? '없는 종목'} - 연습장`)

const ranges = [
  { label: '2주', days: 10 },
  { label: '한 달', days: 20 },
  { label: '석 달', days: 60 },
]

export default function StockPage({ loaderData }: Route.ComponentProps) {
  const { stock } = loaderData
  const notebook = useNotebook()
  const { seed, day, trades } = notebook
  const [range, setRange] = useState(20)

  const all = pricesUntil(seed, stock, day)
  const values = all.slice(-range)
  const price = values.at(-1) ?? stock.basePrice
  const first = values[0] ?? price
  const offset = all.length - values.length
  const holding = readLedger(trades).holdings.find((item) => item.stock.id === stock.id)

  const dayOf = (index: number) => offset + index - HISTORY_DAYS + 1
  const labelOf = (index: number) => {
    const ago = day - dayOf(index)
    return ago === 0 ? '오늘' : `${String(ago)}일 전`
  }

  const notes = new Map<string, ChartNote>()
  for (const trade of trades) {
    const index = trade.day + HISTORY_DAYS - 1 - offset
    if (trade.stockId !== stock.id || index < 0) continue
    const isBuy = trade.side === 'buy'
    notes.set(`${trade.side}${String(index)}`, {
      index,
      text: isBuy ? '샀다' : '팔았다',
      tone: isBuy ? 'up' : 'down',
    })
  }

  return (
    <>
      <Link className="back" to="/practice">
        ← 연습 시세표
      </Link>
      <div className="stock-head">
        <div>
          <h1>{stock.name}</h1>
          <p>{stock.about}</p>
        </div>
        <p className="stock-price">
          <span className="written">{formatWon(price)}</span>
          <Change ratio={changeOn(seed, stock, day)} />
        </p>
      </div>

      <div className="stock-body">
        <div>
          <PenChart
            values={values}
            labelOf={labelOf}
            notes={[...notes.values()]}
            summary={`${labelOf(0)} ${formatWon(first)}에서 오늘 ${formatWon(price)}으로 ${formatPercent(price / first - 1)}`}
          />
          <fieldset className="choices">
            <legend className="visually-hidden">그래프 기간</legend>
            {ranges.map(({ label, days }) => (
              <label key={days}>
                <input
                  type="radio"
                  name="range"
                  checked={range === days}
                  onChange={() => {
                    setRange(days)
                  }}
                />
                <span>{label}</span>
              </label>
            ))}
          </fieldset>

          {holding && (
            <section>
              <h2>내가 가진 {stock.name}</h2>
              <dl className="form-lines">
                <div>
                  <dt>수량</dt>
                  <dd>{formatNumber(holding.quantity)}주</dd>
                </div>
                <div>
                  <dt>평균 산 가격</dt>
                  <dd>{formatWon(holding.cost / holding.quantity)}</dd>
                </div>
                <div>
                  <dt>지금 팔면</dt>
                  <dd>
                    <Change
                      amount={formatSignedWon(price * holding.quantity - holding.cost)}
                      ratio={(price * holding.quantity) / holding.cost - 1}
                    />
                  </dd>
                </div>
              </dl>
            </section>
          )}
        </div>
        <PracticeOrderSlip key={stock.id} notebook={notebook} stock={stock} />
      </div>
    </>
  )
}
