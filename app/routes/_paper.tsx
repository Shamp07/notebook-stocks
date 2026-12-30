import { NavLink, Outlet, useLocation } from 'react-router'

import { InfoTip } from '../components/InfoTip'
import { formatDate, formatMoney, formatWon } from '../lib/format'
import { formatRate, useRate } from '../notebook/exchange'
import { readLedger } from '../notebook/records'
import { useNotebook } from '../notebook/store'

const tabs = [
  { to: '/market', label: '종목' },
  { to: '/portfolio', label: '내 주식' },
  { to: '/journal', label: '매매 일지' },
  { to: '/review', label: '돌아보기' },
]

export default function Paper() {
  const { cash } = readLedger(useNotebook())
  const rate = useRate()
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
            <div className="tip-row">
              <dt>지갑</dt>
              <dd>{formatWon(cash)}</dd>
              <dd>
                <InfoTip label="달러로 얼마인지">
                  {rate ? (
                    <>
                      약 <strong>{formatMoney(cash / rate.won, 'USD')}</strong>
                      <br />
                      1달러 {formatRate(rate.won)}, {formatDate(rate.date)}에 발표된 환율이에요.
                      하루에 한 번 바뀌어요.
                    </>
                  ) : rate === undefined ? (
                    '환율을 불러오고 있어요.'
                  ) : (
                    '지금은 환율을 불러오지 못했어요.'
                  )}
                </InfoTip>
              </dd>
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
