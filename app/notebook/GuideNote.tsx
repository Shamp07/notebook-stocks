import { type ReactNode, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation, useNavigate } from 'react-router'

import {
  canPass,
  endGuide,
  type GuideView,
  guideSteps,
  skipWriting,
  type SlipStep,
  slipSteps,
  startGuide,
  stepOf,
  useGuide,
  useMissing,
} from './guide'
import { LOCK_MINUTES } from './records'
import { marketOf, symbolFromPath } from './stocks'
import { useNotebook } from './store'

interface Content {
  title: string
  text: ReactNode
}

function contentOf(step: GuideView, pathname: string): Content {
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
        title: '왜 사는지 남겨요',
        text: '이유를 하나 고르거나 직접 적어요. 나중에 돌아볼 때 가장 쓸모 있는 칸이에요.',
      }
    case 'write':
      return {
        title: '이제 공책에 적어요',
        text: (
          <>
            <strong>‘샀다고 적기’</strong>를 눌러요. 가격과 금액은 적은 뒤 {LOCK_MINUTES}분까지만
            고칠 수 있어요.
          </>
        ),
      }
    case 'written':
      return {
        title: '첫 줄을 적었어요!',
        text: '적은 거래는 여기에 쌓여요. 이제 산 주식을 어디서 보고 어떻게 파는지 봐요.',
      }
    case 'holding':
      return {
        title: '여기서 지켜보다 팔아요',
        text: (
          <>
            지금 얼마인지 궁금하면 <strong>‘얼마나 올랐을까?’</strong>, 팔고 싶으면{' '}
            <strong>‘팔기’</strong>를 눌러요. 팔고 나면 ‘돌아보기’에서 언제 잘했는지 볼 수 있어요.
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

/** 화면 가장자리, 짚은 테두리, 쪽지 사이를 띄우는 만큼 */
const EDGE = 12
const RING = 8
const GAP = 14

/** 문서 왼쪽 위에서 잰 자리. 문서와 함께 움직이므로 화면을 넘겨도 다시 재지 않는다. */
interface Spot {
  left: number
  top: number
  right: number
  bottom: number
  noteLeft: number
  noteTop: number
  noteBottom: number
}

const targetOf = (step: GuideView): HTMLElement | null =>
  document.querySelector<HTMLElement>(`[data-guide-target='${step}']`)

function measure(step: GuideView, note: HTMLElement): Spot | null {
  const target = targetOf(step)
  if (!target) return null
  const box = target.getBoundingClientRect()
  const page = document.body.getBoundingClientRect()
  const left = Math.round(Math.max(box.left - page.left - RING, 0))
  const right = Math.round(Math.min(box.right - page.left + RING, page.width))
  const top = Math.round(box.top - page.top - RING)
  const bottom = Math.round(box.bottom - page.top + RING)
  // 종목 목록은 길어서 위에, 나머지는 바로 아래에 붙인다.
  const noteTop = step === 'stock' ? Math.max(top - GAP - note.offsetHeight, EDGE) : bottom + GAP
  const noteLeft = Math.max(Math.min(left, page.width - note.offsetWidth - EDGE), EDGE)
  return { left, top, right, bottom, noteLeft, noteTop, noteBottom: noteTop + note.offsetHeight }
}

/** 짚은 곳과 쪽지가 함께 보이도록 넘긴다. 다 들어가지 않으면 쪽지가 보이는 쪽에 맞춘다. */
function reveal(step: GuideView, spot: Spot): void {
  const height = window.innerHeight
  const top = Math.min(spot.top, spot.noteTop) - EDGE
  const bottom = (step === 'stock' ? spot.top : spot.noteBottom) + EDGE
  let y = window.scrollY
  if (y > top) y = top
  if (y < bottom - height) y = bottom - height
  if (y === window.scrollY) return
  const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: y, behavior: isStill ? 'auto' : 'smooth' })
}

/** 처음 온 사람이 첫 거래를 적을 때까지, 할 일 옆으로 옮겨 다니며 하나씩 알려 주는 쪽지 */
export function GuideNote() {
  const { pathname } = useLocation()
  const guide = useGuide()
  const count = useNotebook().records.length
  const [place, setPlace] = useState<{ pathname: string; step: SlipStep }>({
    pathname,
    step: 'chart',
  })
  // 다른 종목을 고르면 그래프부터 다시 본다.
  const slipStep = place.pathname === pathname ? place.step : 'chart'
  const step = stepOf({ guide, pathname, count, slipStep })

  if (!step) return null
  return createPortal(
    <Note
      key={pathname}
      step={step}
      pathname={pathname}
      count={count}
      onMove={(next) => {
        setPlace({ pathname, step: next })
      }}
    />,
    document.body,
  )
}

interface Props {
  step: GuideView
  pathname: string
  count: number
  onMove: (step: SlipStep) => void
}

function Note({ step, pathname, count, onMove }: Props) {
  const ref = useRef<HTMLElement>(null)
  const navigate = useNavigate()
  const missing = useMissing()
  const [spot, setSpot] = useState<Spot | null>(null)

  const slipStep = slipSteps.find((one) => one === step)
  const index = slipStep ? slipSteps.indexOf(slipStep) : -1
  const before = slipSteps[index - 1]
  const after = slipStep && slipSteps[index + 1]
  const isReady = slipStep !== undefined && canPass(slipStep, missing)

  // 그래프나 글씨가 늦게 불려 와 자리가 밀려도 따라가도록, 떠 있는 동안 계속 잰다.
  useEffect(() => {
    let frame = 0
    let last = ''
    const follow = () => {
      frame = requestAnimationFrame(follow)
      if (!ref.current) return
      const next = measure(step, ref.current)
      const text = JSON.stringify(next)
      if (text === last) return
      // 종목 목록은 스스로 넘겨 보므로, 그래프가 불려 와 길이가 바뀌어도 되돌리지 않는다.
      if (next && (step !== 'stock' || last === '' || last === 'null')) reveal(step, next)
      last = text
      setSpot(next)
    }
    follow()
    return () => {
      cancelAnimationFrame(frame)
    }
  }, [step])

  // 터치 화면에서는 자판이 쪽지를 가리므로 직접 누를 때까지 기다린다.
  useEffect(() => {
    if (step !== 'price' && step !== 'amount') return
    if (!window.matchMedia('(pointer: fine)').matches) return
    targetOf(step)?.querySelector('input')?.focus({ preventScroll: true })
  }, [step])

  // 키보드로도 짚은 곳과 쪽지 사이만 오간다.
  const isLocked = spot !== null
  useEffect(() => {
    if (!isLocked) return
    const handleFocus = (event: FocusEvent) => {
      const note = ref.current
      const target = isShownOnly(step) ? null : targetOf(step)
      const { target: to, relatedTarget: from } = event
      if (!note || !(to instanceof Node) || note.contains(to) || target?.contains(to)) return
      const isFromTarget = from instanceof Node && target?.contains(from) === true
      const inside = target?.matches('button')
        ? target
        : (target?.querySelector<HTMLElement>('input') ??
          target?.querySelector<HTMLElement>('a, button'))
      const next = (!isFromTarget && inside) || note.querySelector<HTMLElement>('a, button:enabled')
      next?.focus()
    }
    document.addEventListener('focusin', handleFocus)
    return () => {
      document.removeEventListener('focusin', handleFocus)
    }
  }, [step, isLocked])

  // 칸에서 엔터를 누르면 거래를 적는 대신 다음 차례로 간다.
  useEffect(() => {
    if (!after) return
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement)) return
      event.preventDefault()
      if (isReady) onMove(after)
    }
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('keydown', handleKey)
    }
  }, [after, isReady, onMove])

  const { title, text } = contentOf(step, pathname)
  const number =
    step === 'offer' ? 0 : guideSteps.indexOf(step === 'written' ? 'holding' : step) + 1

  return (
    <>
      {spot && (
        <>
          <div
            className="guide-shade"
            style={{
              clipPath: `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${[
                [spot.left, spot.top],
                [spot.right, spot.top],
                [spot.right, spot.bottom],
                [spot.left, spot.bottom],
                [spot.left, spot.top],
              ]
                .map(([x, y]) => `${String(x)}px ${String(y)}px`)
                .join(', ')})`,
            }}
          />
          <div
            className={`guide-ring ${isShownOnly(step) ? 'shown-only' : ''}`}
            style={{
              left: spot.left,
              top: spot.top,
              width: spot.right - spot.left,
              height: spot.bottom - spot.top,
            }}
          />
        </>
      )}
      <aside
        ref={ref}
        className={`guide-note ${spot ? (step === 'stock' ? 'above' : 'below') : ''}`}
        style={spot ? { left: spot.noteLeft, top: spot.noteTop } : undefined}
        aria-label="공책 쓰는 법"
      >
        <div aria-live="polite">
          {number > 0 && (
            <p className="guide-count">
              <span className="visually-hidden">모두 {guideSteps.length}개 중 </span>
              {number}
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
                if (!pathname.startsWith('/stocks/')) void navigate('/market')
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
          {/* 다시 보는 사람은 거래를 새로 적지 않아도 된다. */}
          {step === 'chart' && count > 0 && (
            <button
              className="text-button"
              type="button"
              onClick={() => {
                skipWriting()
                void navigate('/portfolio')
              }}
            >
              적지 않고 보기
            </button>
          )}
          {before && (
            <button
              className="text-button"
              type="button"
              onClick={() => {
                onMove(before)
              }}
            >
              이전
            </button>
          )}
          {after && (
            <button
              className="button"
              type="button"
              disabled={!isReady}
              onClick={() => {
                onMove(after)
              }}
            >
              다음
            </button>
          )}
          {step === 'written' && (
            <Link className="button" to="/portfolio">
              내 주식 보기
            </Link>
          )}
          {step === 'holding' && (
            <Link className="button" to="/settings">
              다음
            </Link>
          )}
          {step === 'code' && (
            <button className="button" type="button" onClick={endGuide}>
              마치기
            </button>
          )}
        </div>
      </aside>
    </>
  )
}

/** 보기만 하고 누르지는 못하게 할 차례. 여기서 다른 쪽으로 새면 차례가 끊긴다. */
function isShownOnly(step: GuideView): boolean {
  return step === 'written' || step === 'holding'
}
