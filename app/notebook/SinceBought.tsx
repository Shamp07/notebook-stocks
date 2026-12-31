import { type SyntheticEvent, useState } from 'react'

import { InfoTip } from '../components/InfoTip'
import { directionOf, formatSignedWon, formatTime } from '../lib/format'
import { decimalOf } from '../lib/input'
import { isStale, type Standing } from './profit'
import { send } from './store'
import { useNow } from './useNow'

function percentText(value: number): string {
  const sign = value < 0 ? '−' : '+'
  return `${value === 0 ? '' : sign}${Math.abs(value).toFixed(2)}%`
}

/** 수익률 그래프에서 본 숫자를 적는 칸 */
function GlanceForm({ onDone }: { onDone: () => void }) {
  // 아이폰의 숫자 자판에는 빼기가 없어 부호는 단추로도 바꾼다.
  const [isMinus, setIsMinus] = useState(false)
  const [text, setText] = useState('')
  const [problem, setProblem] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  const isReady = text !== '' && Number.isFinite(Number(text)) && !isBusy

  const save = async () => {
    setIsBusy(true)
    const reply = await send({ type: 'glance', percent: Number(text) * (isMinus ? -1 : 1) })
    setIsBusy(false)
    if ('problem' in reply) setProblem(reply.problem)
    else onDone()
  }

  const handleSubmit = (event: SyntheticEvent) => {
    event.preventDefault()
    if (isReady) void save()
  }

  return (
    <form className="glance" onSubmit={handleSubmit}>
      <button
        className={isMinus ? 'down' : 'up'}
        type="button"
        aria-label={isMinus ? '손해. 누르면 이익으로 바꾸기' : '이익. 누르면 손해로 바꾸기'}
        onClick={() => {
          setIsMinus(!isMinus)
        }}
      >
        {isMinus ? '−' : '+'}
      </button>
      <input
        className="line-input written"
        inputMode="decimal"
        autoComplete="off"
        enterKeyHint="done"
        aria-label="수익률 그래프의 파란 숫자"
        placeholder="1.43"
        value={text}
        onChange={(event) => {
          const typed = event.target.value
          if (/[-−]/.test(typed)) setIsMinus(true)
          if (typed.includes('+')) setIsMinus(false)
          setText(decimalOf(typed, 4))
        }}
      />
      <span>%</span>
      <button className="text-button" type="submit" disabled={!isReady}>
        적기
      </button>
      {problem && <p role="status">{problem}</p>}
    </form>
  )
}

interface Props {
  standing: Standing
  /** 미국 주식과 국내 주식을 함께 가졌는지 */
  isMixed: boolean
}

/** 가진 주식이 처음 살 때보다 얼마나 올랐는지. 미국 주식은 그래프에서 본 수익률을 적으면 나온다. */
export function SinceBought({ standing, isMixed }: Props) {
  const { value, cost, basis, at, percent } = standing
  const [isWriting, setIsWriting] = useState(false)
  const now = useNow()

  const ratio = cost > 0 ? Math.round((value / cost - 1) * 10_000) / 100 : 0
  const isAsking = basis === 'unknown' || (isWriting && basis !== 'none')
  const isOld = at !== null && isStale(at, now)
  // 오늘 적은 것이면 시각만 보여 준다.
  const when =
    at?.slice(0, 10) === now.slice(0, 10) ? at.slice(11, 16) : formatTime(at?.slice(0, 16) ?? '')

  return (
    <div className="since-bought" data-guide-target="since">
      <dt className="tip-row">
        처음보다
        <InfoTip label="처음보다를 보는 방법">
          가진 주식이 처음 살 때보다 얼마나 올랐는지예요.
          {basis !== 'none' && (
            <>
              {' '}
              아래 <strong>‘지금 수익률’ 그래프의 파란 숫자</strong>를 그대로 적어 주세요. −1.43이면
              −를 고르고 1.43을 적어요. 얼마를 벌거나 잃었는지 원으로 계산해요.
            </>
          )}
        </InfoTip>
      </dt>
      <dd>
        {isAsking ? (
          <GlanceForm
            onDone={() => {
              setIsWriting(false)
            }}
          />
        ) : (
          <span className={`pen ${directionOf(ratio)}`}>
            {formatSignedWon(value - cost)} {percentText(ratio)}
          </span>
        )}
        {!isAsking && at && (
          <p>
            <span>
              {when}에 {percent === null ? '본 가격' : `적은 ${percentText(percent)}`} 기준
              {isMixed && ', 국내 주식도 합침'}
            </span>
            <button
              className={isOld ? 'refresh' : 'text-button'}
              type="button"
              onClick={() => {
                setIsWriting(true)
              }}
            >
              {isOld ? '갱신하기' : '고치기'}
            </button>
          </p>
        )}
        {isAsking && basis !== 'unknown' && (
          <p>
            <button
              className="text-button"
              type="button"
              onClick={() => {
                setIsWriting(false)
              }}
            >
              그만두기
            </button>
          </p>
        )}
      </dd>
    </div>
  )
}
