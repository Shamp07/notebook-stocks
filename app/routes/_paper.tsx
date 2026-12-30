import { NavLink, Outlet, useLocation } from 'react-router'

import { formatMoney } from '../lib/format'
import { readLedger } from '../notebook/records'
import { useNotebook } from '../notebook/store'

const tabs = [
  { to: '/market', label: '종목' },
  { to: '/portfolio', label: '내 주식' },
  { to: '/journal', label: '매매 일지' },
  { to: '/review', label: '돌아보기' },
]

export default function Paper() {
  const { cash } = readLedger(useNotebook().records)
  const { pathname } = useLocation()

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
        <div className="dateline wallets">
          <dl>
            <div>
              <dt>원 지갑</dt>
              <dd>{formatMoney(cash.KRW, 'KRW')}</dd>
            </div>
            <div>
              <dt>달러 지갑</dt>
              <dd>{formatMoney(cash.USD, 'USD')}</dd>
            </div>
          </dl>
        </div>
        <main>
          <Outlet />
        </main>
      </div>
    </div>
  )
}
