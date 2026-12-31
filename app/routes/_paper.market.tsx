import { type SyntheticEvent, useState } from 'react'
import { Link, useNavigate } from 'react-router'

import { formatShares } from '../lib/format'
import { readLedger } from '../notebook/records'
import { codeOf, exchanges, isSymbol, type Market, marketOf, pathOf } from '../notebook/stocks'
import { send, stocksOf, useNotebook } from '../notebook/store'
import { TradingViewChart } from '../notebook/TradingViewChart'
import { pageMeta } from '../lib/seo'
import type { Route } from './+types/_paper.market'

export const meta: Route.MetaFunction = () =>
  pageMeta({
    title: '모의투자 종목, 국내와 미국 주식 - 공책 주식',
    description:
      '삼성전자, SK하이닉스부터 애플, 엔비디아, 테슬라까지. 실제 그래프를 보고 가상의 돈으로 사고팔 종목을 고르세요. 목록에 없으면 종목 코드로 추가합니다.',
    path: '/market',
  })

const markets: { id: Market; label: string }[] = [
  { id: 'us', label: '미국' },
  { id: 'kr', label: '국내' },
]

function AddStock() {
  const notebook = useNotebook()
  const [problem, setProblem] = useState('')
  const navigate = useNavigate()
  const [exchange, setExchange] = useState<string>('NASDAQ')
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const symbol = `${exchange}:${code.trim().toUpperCase()}`
  const isWrong = code !== '' && !isSymbol(symbol)

  const add = async () => {
    if (!stocksOf(notebook).some((stock) => stock.symbol === symbol)) {
      const stock = { symbol, name: name.trim() || codeOf(symbol) }
      const reply = await send({ type: 'add', stock })
      if ('problem' in reply) {
        setProblem(reply.problem)
        return
      }
    }
    void navigate(pathOf(symbol))
  }

  const handleSubmit = (event: SyntheticEvent) => {
    event.preventDefault()
    if (!isSymbol(symbol)) return
    void add()
  }

  return (
    <form className="add-stock" onSubmit={handleSubmit}>
      <h2>찾는 종목이 없나요?</h2>
      <div className="add-fields">
        <label>
          시장
          <select
            value={exchange}
            onChange={(event) => {
              setExchange(event.target.value)
            }}
          >
            {exchanges.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          종목 코드
          <input
            className="line-input"
            value={code}
            autoComplete="off"
            autoCapitalize="characters"
            maxLength={10}
            placeholder={exchange === 'KRX' ? '005930' : 'AAPL'}
            aria-describedby="code-problem"
            onChange={(event) => {
              setCode(event.target.value)
              setProblem('')
            }}
          />
        </label>
        <label>
          부를 이름
          <input
            className="line-input"
            value={name}
            maxLength={20}
            placeholder="안 적으면 코드로"
            onChange={(event) => {
              setName(event.target.value)
            }}
          />
        </label>
        <button className="button" type="submit" disabled={!isSymbol(symbol)}>
          추가하기
        </button>
      </div>
      <p id="code-problem" className="slip-problem">
        {problem}
        {isWrong &&
          (exchange === 'KRX'
            ? '국내 종목 코드는 여섯 자리예요.'
            : '미국 종목 코드는 영문이에요. 예: AAPL')}
      </p>
    </form>
  )
}

export default function MarketPage() {
  const notebook = useNotebook()
  const [market, setMarket] = useState<Market>('us')
  const [query, setQuery] = useState('')

  const { holdings } = readLedger(notebook)
  const word = query.trim().toLowerCase()
  const rows = stocksOf(notebook).filter(({ symbol, name }) =>
    word
      ? name.toLowerCase().includes(word) || codeOf(symbol).toLowerCase().includes(word)
      : marketOf(symbol) === market,
  )

  return (
    <>
      <h1>종목</h1>
      <div data-guide-target="stock">
        <div className="market-tools">
          <fieldset className="choices">
            <legend className="visually-hidden">시장</legend>
            {markets.map(({ id, label }) => (
              <label key={id}>
                <input
                  type="radio"
                  name="market"
                  checked={!word && market === id}
                  onChange={() => {
                    setMarket(id)
                    setQuery('')
                  }}
                />
                <span>{label}</span>
              </label>
            ))}
          </fieldset>
          <input
            className="line-input"
            type="search"
            aria-label="종목 찾기"
            placeholder="이름이나 코드로 찾기"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
            }}
          />
        </div>

        {rows.length === 0 && <p className="written pen">그런 종목은 아직 없다.</p>}
        <ul className="stock-cards">
          {rows.map(({ symbol, name }) => {
            const held = holdings.find((item) => item.symbol === symbol)?.quantity ?? 0
            return (
              <li key={symbol}>
                <Link to={pathOf(symbol)}>
                  <strong>{name}</strong>
                  <small>{codeOf(symbol)}</small>
                  {held > 0 && <mark>{formatShares(held)}주 보유</mark>}
                </Link>
                {marketOf(symbol) === 'us' && (
                  <TradingViewChart symbol={symbol} name={name} size="mini" />
                )}
              </li>
            )
          })}
        </ul>
      </div>

      <AddStock />
      <p className="footnote">
        그래프는{' '}
        <a href="https://kr.tradingview.com/" target="_blank" rel="noopener nofollow noreferrer">
          TradingView
        </a>
        가 보여 주는 실제 시세입니다. 늦게 표시될 수 있습니다. 국내 종목은 새 창에서 그래프를
        엽니다. 지어낸 시세로 연습하려면 <Link to="/practice">연습장</Link>을 펴 보세요.
      </p>
    </>
  )
}
