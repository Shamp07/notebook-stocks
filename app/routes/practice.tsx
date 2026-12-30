import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'

import { formatWon } from '../lib/format'
import { readLedger, totalAssets } from '../practice/engine'
import { updateNotebook, useNotebook } from '../practice/store'

const tabs = [
  { to: '/practice', label: '시세표' },
  { to: '/practice/portfolio', label: '내 주식' },
  { to: '/practice/journal', label: '매매 일지' },
]

export default function Practice() {
  const notebook = useNotebook()
  const { pathname } = useLocation()
  const [turns, setTurns] = useState(0)

  const handleNextDay = () => {
    updateNotebook((current) => ({ ...current, day: current.day + 1 }))
    setTurns((count) => count + 1)
  }

  return (
    <div className="notebook">
      <nav className="tabs" aria-label="공책 쪽">
        {tabs.map(({ to, label }) => (
          <NavLink
            key={to}
            to={to}
            end
            className={({ isActive }) =>
              isActive || (to === '/practice' && pathname.startsWith('/practice/stocks/'))
                ? 'active'
                : ''
            }
          >
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="sheet">
        <div className="dateline">
          <dl>
            <div aria-live="polite">
              <dt>날짜</dt>
              <dd>{notebook.day}일째</dd>
            </div>
            <div>
              <dt>총자산</dt>
              <dd>{formatWon(totalAssets(notebook))}</dd>
            </div>
            <div className="dateline-cash">
              <dt>현금</dt>
              <dd>{formatWon(readLedger(notebook.trades).cash)}</dd>
            </div>
          </dl>
          <button className="button next-day" type="button" onClick={handleNextDay}>
            하루 넘기기
          </button>
        </div>
        <p className="practice-note">
          연습장입니다. 지어낸 회사와 시세로 연습하며, 공책의 기록과는 따로 저장됩니다.{' '}
          <Link to="/market">공책으로 돌아가기</Link>
        </p>
        <main>
          <Outlet />
        </main>
        {turns > 0 && <div key={turns} className="turning-page" aria-hidden="true" />}
      </div>
    </div>
  )
}
