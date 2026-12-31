import { type ReactNode, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'

import {
  endGuide,
  type GuideStep,
  guideSteps,
  skipWriting,
  type SlipStep,
  startGuide,
  stepOf,
  useGuide,
} from './guide'
import { LOCK_MINUTES } from './records'
import { marketOf, symbolFromPath } from './stocks'
import { useNotebook } from './store'

const nextStep: Record<Exclude<SlipStep, 'reason'>, SlipStep> = {
  chart: 'price',
  price: 'amount',
  amount: 'reason',
}

interface Content {
  title: string
  text: ReactNode
}

function contentOf(step: GuideStep | 'offer', pathname: string, hasWritten: boolean): Content {
  const symbol = symbolFromPath(pathname.slice('/stocks/'.length))
  const isUs = symbol !== null && marketOf(symbol) === 'us'

  switch (step) {
    case 'offer':
      return {
        title: '공책 주식이 처음인가요?',
        text: '종목을 골라 첫 거래를 적는 것까지 함께 해 봐요. 돈은 모두 가상이에요.',
      }
    case 'stock':
      return {
        title: '종목을 하나 골라요',
        text: '아는 회사면 좋아요. 미국 주식은 공책 안에서, 국내 주식은 새 창에서 그래프를 봐요.',
      }
    case 'chart':
      return {
        title: '지금 가격을 찾아요',
        text: isUs ? (
          <>
            그래프 <strong>오른쪽 눈금에 초록이나 빨강으로 칠해진 숫자</strong>가 지금 가격이에요.
          </>
        ) : (
          <>
            새 창으로 그래프를 열면 <strong>종목 이름 아래 가장 큰 숫자</strong>가 지금 가격이에요.
          </>
        ),
      }
    case 'price':
      return {
        title: '본 가격을 적어요',
        text: '가격은 저절로 들어오지 않아요. 방금 본 숫자를 ‘1주에 얼마’에 그대로 옮겨 적어요.',
      }
    case 'amount':
      return {
        title: '얼마어치 살지 정해요',
        text: isUs
          ? '원으로 적으면 몇 주인지 공책이 계산해요. 처음이라면 10만 원만 눌러 봐도 좋아요.'
          : '원으로 적으면 몇 주인지 공책이 계산해요. 국내 주식은 한 주 가격보다 많이 적어야 해요.',
      }
    case 'reason':
      return {
        title: '이유를 고르고 적어요',
        text: (
          <>
            나중에 돌아볼 때 가장 쓸모 있는 칸이에요. 다 됐으면 쪽지 아래의{' '}
            <strong>‘샀다고 적기’</strong>를 눌러요. 가격과 금액은 {LOCK_MINUTES}분 안에만 고칠 수
            있어요.
          </>
        ),
      }
    case 'holding':
      if (pathname !== '/portfolio')
        return {
          title: hasWritten ? '첫 줄을 적었어요!' : '산 주식은 ‘내 주식’에 모여요',
          text: '이제 산 주식을 어디서 보고 어떻게 파는지 봐요.',
        }
      return {
        title: '여기서 지켜보다 팔아요',
        text: (
          <>
            산 주식마다 지금 가격을 적으면 손익을 다시 계산하고, <strong>‘팔기’</strong>를 누르면
            파는 쪽지가 나와요. 팔고 나면 ‘돌아보기’에서 언제 잘했는지 볼 수 있어요.
          </>
        ),
      }
    case 'code':
      return {
        title: '마지막으로 코드를 챙겨요',
        text: (
          <>
            회원가입이 없어서 이 코드가 공책의 열쇠예요. <strong>잃어버리면 찾을 수 없으니</strong>{' '}
            복사해서 나만 보는 곳에 두세요.
          </>
        ),
      }
  }
}

/** 처음 온 사람이 첫 거래를 적을 때까지 곁에 붙어 다니는 쪽지 */
export function GuideNote() {
  const { pathname } = useLocation()
  // 쪽을 넘기면 새로 짚고, 다른 종목을 고르면 그래프부터 다시 본다.
  return <Note key={pathname} pathname={pathname} />
}

function Note({ pathname }: { pathname: string }) {
  const guide = useGuide()
  const count = useNotebook().records.length
  const [slipStep, setSlipStep] = useState<SlipStep>('chart')
  const step = stepOf({ guide, pathname, count, slipStep })

  // 짚어 줄 곳은 app.css가 html의 표시와 `data-guide-target`을 견주어 칠한다.
  useEffect(() => {
    if (!step) return
    const root = document.documentElement
    root.dataset.guide = step
    const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    document
      .querySelector(`[data-guide-target='${step}']`)
      ?.scrollIntoView({ block: 'nearest', behavior: isStill ? 'auto' : 'smooth' })
    return () => {
      delete root.dataset.guide
    }
  }, [step])

  if (!step) return null
  const { title, text } = contentOf(step, pathname, guide.count >= 0)

  return (
    <aside className="guide-note" aria-label="공책 쓰는 법">
      <div aria-live="polite">
        {step !== 'offer' && (
          <p className="guide-count">
            <span className="visually-hidden">모두 {guideSteps.length}개 중 </span>
            {guideSteps.indexOf(step) + 1}
            <span aria-hidden="true"> / {guideSteps.length}</span>
          </p>
        )}
        <h2>{title}</h2>
        <p>{text}</p>
      </div>
      <div className="guide-actions">
        {step !== 'code' && (
          <button className="text-button" type="button" onClick={endGuide}>
            {step === 'offer' ? '괜찮아요' : '그만 보기'}
          </button>
        )}
        {step === 'offer' && (
          <button
            className="button"
            type="button"
            onClick={() => {
              startGuide(count)
            }}
          >
            따라 해 보기
          </button>
        )}
        {step === 'stock' && pathname !== '/market' && (
          <Link className="button" to="/market">
            종목 보기
          </Link>
        )}
        {(step === 'chart' || step === 'price' || step === 'amount') && (
          <button
            className="button"
            type="button"
            onClick={() => {
              setSlipStep(nextStep[step])
            }}
          >
            다음
          </button>
        )}
        {step === 'reason' && (
          <button className="text-button" type="button" onClick={skipWriting}>
            적지 않고 넘어가기
          </button>
        )}
        {step === 'holding' &&
          (pathname === '/portfolio' ? (
            <Link className="button" to="/settings">
              다음
            </Link>
          ) : (
            <Link className="button" to="/portfolio">
              내 주식 보기
            </Link>
          ))}
        {step === 'code' && (
          <button className="button" type="button" onClick={endGuide}>
            마치기
          </button>
        )}
      </div>
    </aside>
  )
}
