import { type SyntheticEvent, useState } from 'react'
import { Link, useNavigate } from 'react-router'

import { CoverGuide } from '../components/CoverGuide'
import { pageMeta, SHARE_IMAGE, SITE, SITE_NAME } from '../lib/seo'
import { startGuideIfNew } from '../notebook/guide'
import { NAME_MAX } from '../notebook/records'
import { openNotebook, useNotebook } from '../notebook/store'
import type { Route } from './+types/_index'

const description =
  '진짜 주식 그래프를 보고, 가상의 돈으로 사고판 가격과 이유를 직접 적는 무료 모의투자 공책입니다. 회원가입 없이 국내와 미국 주식을 연습하고 매매 일지로 돌아봅니다.'

export const meta: Route.MetaFunction = () => [
  ...pageMeta({
    title: `${SITE_NAME} - 그래프 보고 직접 적는 주식 모의투자`,
    description,
    path: '/',
    share: {
      title: '공책 주식, 무료 주식 모의투자',
      description: '진짜 그래프를 보고 가상의 돈으로 사고팔아 보세요. 회원가입 없이 무료예요.',
    },
  }),
  {
    'script:ld+json': {
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'WebSite', name: SITE_NAME, url: `${SITE}/`, inLanguage: 'ko' },
        {
          '@type': 'WebApplication',
          name: SITE_NAME,
          url: `${SITE}/`,
          description,
          image: SHARE_IMAGE,
          applicationCategory: 'FinanceApplication',
          operatingSystem: 'Web',
          inLanguage: 'ko',
          isAccessibleForFree: true,
          offers: { '@type': 'Offer', price: 0, priceCurrency: 'KRW' },
        },
      ],
    },
  },
]

export default function Cover() {
  const notebook = useNotebook()
  const navigate = useNavigate()
  /** 여기서 쓴 이름. 아직 손대지 않았으면 null */
  const [typed, setTyped] = useState<string | null>(null)
  const name = typed ?? notebook.name
  // 이미 이름을 쓴 사람에게는 다시 묻지 않는다. 바꾸는 곳은 설정이다.
  const isNamed = typed === null && notebook.name !== ''
  const [problem, setProblem] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  const count = notebook.records.length

  const open = async () => {
    setIsBusy(true)
    const reply = await openNotebook(name.trim())
    setIsBusy(false)
    if ('problem' in reply) setProblem(reply.problem)
    else {
      startGuideIfNew(reply.notebook.records.length)
      void navigate('/market')
    }
  }

  const handleSubmit = (event: SyntheticEvent) => {
    event.preventDefault()
    void open()
  }

  return (
    <main>
      <div className="cover-page">
        <form className="cover-intro" onSubmit={handleSubmit}>
          <h1>
            주식, 공책에
            <br />
            먼저 써 보세요
          </h1>
          <p>
            진짜 그래프를 보고, 가상의 돈으로 사고판 가격과 이유를 직접 적는 공책입니다. 적을수록
            내가 언제 잘하는지 보입니다.
          </p>
          {!isNamed && (
            <div className="cover-name">
              <label id="cover-name-label" htmlFor="cover-name">
                누구의 공책인가요?
              </label>
              <input
                id="cover-name"
                className="line-input written"
                aria-labelledby="cover-name-label"
                aria-describedby="cover-name-help"
                value={name}
                maxLength={NAME_MAX}
                placeholder="이름이나 별명"
                autoComplete="nickname"
                enterKeyHint="go"
                onChange={(event) => {
                  setTyped(event.target.value)
                }}
              />
              <small id="cover-name-help">
                순위와 라운지에 보여요. 비워 두고 나중에 써도 돼요.
              </small>
            </div>
          )}
          <button className="button" type="submit" disabled={isBusy}>
            {count > 0 ? '이어서 쓰기' : '공책 펴기'}
          </button>
          <p className="cover-progress" role="status">
            {problem}
          </p>
          <p className="cover-agree">
            공책을 펴면 <Link to="/terms">이용 안내</Link>와{' '}
            <Link to="/privacy">개인정보 안내</Link>에 동의하는 거예요.
          </p>
          {count > 0 && <p className="cover-progress">지금까지 {count}번 적었어요.</p>}
          <ul className="cover-links">
            <li>
              <Link to="/practice">지어낸 시세로 연습하기</Link>
            </li>
            <li>
              <Link to="/settings">쓰던 공책 열기</Link>
            </li>
          </ul>
          <p className="cover-safe">
            <strong>진짜 돈은 오가지 않아요.</strong> 입금, 결제, 회원가입이 없고 특정 주식을 권하지
            않는 연습용 공책이에요. 그래프는 TradingView의 공식 위젯이에요.
          </p>
        </form>

        <div className="cover">
          <p className="cover-title">공책 주식</p>
          <svg className="cover-drawing" viewBox="0 0 320 150" aria-hidden="true">
            <polyline points="14,96 32,84 50,92 68,70 86,78 104,104 122,128 140,112 158,118 176,88 194,94 212,62 230,70 248,40 266,24 284,44 306,36" />
            <circle className="low" cx="122" cy="128" r="11" />
            <circle className="high" cx="266" cy="24" r="11" />
          </svg>
          <div className="cover-label">
            {/* 왼쪽에 쓰는 이름이 그대로 적힌다. 여기를 눌러도 쓸 수 있다. */}
            <label htmlFor="cover-name">
              <span>이름</span>
              <span className={`written ${name.length > 7 ? 'long' : ''}`}>{name}</span>
            </label>
            <p>
              <span>과목</span>
              <span className="written">모의투자</span>
            </p>
          </div>
        </div>
      </div>
      <CoverGuide />
    </main>
  )
}
