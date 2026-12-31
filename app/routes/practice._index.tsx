import { useState } from 'react'
import { Link } from 'react-router'

import { Change } from '../components/Change'
import { Sparkline } from '../practice/Sparkline'
import { formatWon } from '../lib/format'
import { changeOn, newsOn, priceOn, pricesUntil, readLedger, stocks } from '../practice/engine'
import { useNotebook } from '../practice/store'
import { pageMeta } from '../lib/seo'
import type { Route } from './+types/practice._index'

export const meta: Route.MetaFunction = () =>
  pageMeta({
    title: '주식 연습장, 지어낸 시세로 하루씩 연습 - 공책 주식',
    description:
      '지어낸 회사와 시세로 하루씩 넘기며 주식을 사고파는 연습장입니다. 장이 열리기를 기다리지 않고 소식과 그래프를 보며 매매를 연습합니다.',
    path: '/practice',
  })

const orders = [
  { id: 'up', label: '많이 오른 순' },
  { id: 'down', label: '많이 내린 순' },
  { id: 'name', label: '이름순' },
] as const

type Order = (typeof orders)[number]['id']

export default function Market() {
  const { seed, day, trades } = useNotebook()
  const [order, setOrder] = useState<Order>('up')

  const { holdings } = readLedger(trades)
  const news = newsOn(seed, day)
  const rows = stocks
    .map((stock) => ({
      stock,
      price: priceOn(seed, stock, day),
      change: changeOn(seed, stock, day),
      recent: pricesUntil(seed, stock, day).slice(-20),
      held: holdings.find((item) => item.stock.id === stock.id)?.quantity ?? 0,
    }))
    .toSorted((a, b) => {
      if (order === 'name') return a.stock.name.localeCompare(b.stock.name, 'ko')
      return order === 'up' ? b.change - a.change : a.change - b.change
    })

  return (
    <>
      <h1>연습 시세표</h1>

      <section className="news" aria-label="오늘의 소식">
        <h2>오늘의 소식</h2>
        {news.length === 0 ? (
          <p>조용한 하루입니다.</p>
        ) : (
          <ul>
            {news.map(({ stock, good, text }) => (
              <li key={stock.id}>
                <Link to={`/practice/stocks/${stock.id}`}>{stock.name}</Link>{' '}
                <span className={`pen ${good ? 'up' : 'down'}`}>{text}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <fieldset className="choices">
        <legend className="visually-hidden">정렬</legend>
        {orders.map(({ id, label }) => (
          <label key={id}>
            <input
              type="radio"
              name="order"
              checked={order === id}
              onChange={() => {
                setOrder(id)
              }}
            />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>

      <table className="ledger market">
        <thead>
          <tr>
            <th scope="col">종목</th>
            <th scope="col" className="col-spark">
              최근 20일
            </th>
            <th scope="col">가격</th>
            <th scope="col">어제보다</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ stock, price, change, recent, held }) => (
            <tr key={stock.id}>
              <th scope="row">
                <Link className="row-link" to={`/practice/stocks/${stock.id}`}>
                  {stock.name}
                </Link>
                <small>
                  {stock.sector}
                  {held > 0 && <mark>{held}주 보유</mark>}
                </small>
              </th>
              <td className="col-spark">
                <Sparkline values={recent} />
              </td>
              <td className="written">{formatWon(price)}</td>
              <td>
                <Change ratio={change} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="footnote">모두 지어낸 회사와 가격입니다. 수수료와 세금은 계산하지 않습니다.</p>
    </>
  )
}
