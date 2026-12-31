import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'

import { InfoTip } from '../components/InfoTip'
import { RateNote } from '../components/RateNote'
import { Ranking } from '../components/Ranking'
import { formatMoney, formatWon } from '../lib/format'
import { formatRate, useRate } from '../notebook/exchange'
import { GuideNote } from '../notebook/GuideNote'
import { readLedger } from '../notebook/records'
import { refresh, useNotebook } from '../notebook/store'

const tabs = [
  { to: '/news', label: '뉴스' },
  { to: '/lounge', label: '라운지' },
  { to: '/market', label: '종목' },
  { to: '/portfolio', label: '내 주식' },
  { to: '/journal', label: '매매 일지' },
  { to: '/review', label: '돌아보기' },
  { to: '/settings', label: '설정' },
]

export default function Paper() {
  const { cash } = readLedger(useNotebook())
  const rate = useRate()
  const { pathname } = useLocation()
  const [isOffline, setIsOffline] = useState(false)

  // 다른 기기에서 적은 것도 보이도록 공책을 펴거나 이 탭으로 돌아올 때마다 다시 읽는다.
  useEffect(() => {
    const load = () => {
      if (document.visibilityState === 'hidden') return
      void refresh().then((isRead) => {
        setIsOffline(!isRead)
      })
    }
    load()
    document.addEventListener('visibilitychange', load)
    return () => {
      document.removeEventListener('visibilitychange', load)
    }
  }, [])

  return (
    <div className="notebook with-ranking">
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
                      1달러 {formatRate(rate.won)}이에요. 한 시간마다 새로 받아 오고, 모두 같은
                      환율을 써요.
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
          {rate && <RateNote rate={rate} />}
        </div>
        {isOffline && (
          <p className="offline" role="status">
            공책을 새로 불러오지 못해 마지막으로 받은 내용을 보여 줘요.
          </p>
        )}
        <main>
          <Outlet />
        </main>
        <footer>
          <Link to="/terms">이용 안내</Link>
          <Link to="/privacy">개인정보 안내</Link>
        </footer>
      </div>
      <Ranking />
      <GuideNote />
    </div>
  )
}
