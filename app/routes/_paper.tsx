import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'

import { formatWon } from '../game/format'
import { readLedger, totalAssets } from '../game/engine'
import { updateNotebook, useNotebook } from '../game/store'

const tabs = [
  { to: '/market', label: '시세표' },
  { to: '/portfolio', label: '내 주식' },
  { to: '/journal', label: '매매 일지' },
]

export default function Paper() {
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
            className={({ isActive }) =>
              isActive || (to === '/market' && pathname.startsWith('/stocks/')) ? 'active' : ''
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
        <main>
          <Outlet />
        </main>
        {turns > 0 && <div key={turns} className="turning-page" aria-hidden="true" />}
      </div>
    </div>
  )
}
