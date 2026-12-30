import { type SyntheticEvent, useState } from 'react'
import { useNavigate } from 'react-router'

import { formatWon } from '../game/format'
import { NAME_MAX, pricesUntil, stocks, totalAssets } from '../game/engine'
import { updateNotebook, useNotebook } from '../game/store'

/** 표지 그림. 지금 공책의 첫 종목 가격을 그대로 그린다. */
function CoverDrawing({ seed, day }: { seed: number; day: number }) {
  const [stock] = stocks
  if (!stock) return null
  const prices = pricesUntil(seed, stock, day).slice(-40)
  const min = Math.min(...prices)
  const span = Math.max(...prices) - min || 1
  const points = prices.map((price, index) => ({
    x: 14 + (index / (prices.length - 1)) * 292,
    y: 128 - ((price - min) / span) * 104,
  }))
  const high = points.reduce((best, point) => (point.y < best.y ? point : best))
  const low = points.reduce((best, point) => (point.y > best.y ? point : best))

  return (
    <svg className="cover-drawing" viewBox="0 0 320 150" aria-hidden="true">
      <polyline points={points.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')} />
      <circle className="low" cx={low.x} cy={low.y} r="11" />
      <circle className="high" cx={high.x} cy={high.y} r="11" />
    </svg>
  )
}

export default function Cover() {
  const notebook = useNotebook()
  const navigate = useNavigate()
  const [name, setName] = useState(notebook.name)
  const isUsed = notebook.day > 1 || notebook.trades.length > 0

  const handleSubmit = (event: SyntheticEvent) => {
    event.preventDefault()
    updateNotebook((current) => ({ ...current, name: name.trim() }))
    void navigate('/market')
  }

  return (
    <main className="cover-page">
      <form id="open-notebook" className="cover-intro" onSubmit={handleSubmit}>
        <h1>
          주식, 공책에
          <br />
          먼저 써 보세요
        </h1>
        <p>
          가상의 1,000만 원으로 사고팔고, 왜 그랬는지 적어 두는 공책입니다. 책장을 넘기면 하루가
          지나갑니다.
        </p>
        <button className="button" type="submit">
          {isUsed ? '이어서 쓰기' : '공책 펴기'}
        </button>
        {isUsed && (
          <p className="cover-progress">
            {notebook.day}일째, 총자산 {formatWon(totalAssets(notebook))}
          </p>
        )}
      </form>

      <div className="cover">
        <p className="cover-title">공책 주식</p>
        <CoverDrawing seed={notebook.seed} day={notebook.day} />
        <div className="cover-label">
          <label>
            <span>이름</span>
            <input
              form="open-notebook"
              value={name}
              maxLength={NAME_MAX}
              placeholder="여기에 써 주세요"
              autoComplete="nickname"
              onChange={(event) => {
                setName(event.target.value)
              }}
            />
          </label>
          <p>
            <span>과목</span>
            <span className="written">모의투자</span>
          </p>
        </div>
      </div>
    </main>
  )
}
