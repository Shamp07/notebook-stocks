import { type SyntheticEvent, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'

import { PenCircle } from '../components/PenCircle'
import { directionOf, formatPercent, formatShares, formatSignedWon, formatWon } from '../lib/format'
import { digitsOf, withCommas } from '../lib/input'
import { notePrice } from './looks'
import { type BroughtPrice, gainOf } from './profit'
import type { Holding, Notebook } from './records'
import { codeOf, pathOf } from './stocks'
import { nameOf, nowText, useMyId } from './store'

/** 산 가격에서 어떻게 움직였는지 한 줄로 */
function movedText(average: number, price: number): string {
  const moved = Math.round(price - average)
  if (moved === 0) return '산 가격과 같아요.'
  return `1주에 ${formatWon(Math.abs(moved))} ${moved > 0 ? '올랐어요' : '내렸어요'}.`
}

interface CheckProps {
  holding: Holding
  /** 다음에 볼 종목의 이름. 마지막이면 없음 */
  nextName: string | undefined
  onNext: () => void
}

/** 종목 하나의 그래프로 가는 길과, 지금 가격을 적는 칸 */
function Check({ holding, nextName, onNext }: CheckProps) {
  const { symbol, quantity, average } = holding
  const owner = useMyId()

  const [text, setText] = useState('')
  const [checked, setChecked] = useState<BroughtPrice | null>(null)
  const nextRef = useRef<HTMLButtonElement>(null)
  const resultRef = useRef<HTMLDivElement>(null)

  const price = Number(text)
  // 확인한 뒤에 칸을 고치면 다시 확인할 때까지 결과를 감춘다.
  const shown = checked?.price === price ? checked : null
  const gain = shown && gainOf(holding, price, 1)

  // 화면이 낮으면 결과가 아래에 가려진다.
  useEffect(() => {
    if (shown) resultRef.current?.scrollIntoView({ block: 'nearest' })
  }, [shown])

  const handleSubmit = (event: SyntheticEvent) => {
    event.preventDefault()
    if (!(price > 0)) return
    setChecked({ price, checkedAt: Date.now() })
    notePrice(owner, symbol, { price, at: nowText() })
    // 엔터만 눌러 다음 종목으로 넘어갈 수 있게 한다. 터치 화면에서는 자판도 내려간다.
    nextRef.current?.focus({ preventScroll: true })
  }

  return (
    <>
      <p className="check-paid">
        {formatShares(quantity)}주, 1주에 평균 {formatWon(average)}에 삼
      </p>

      <div className="check-outside">
        <p>국내 주식은 새 창에서 지금 가격을 보고 아래에 적어 주세요.</p>
        <a
          className="button"
          href={`https://finance.naver.com/item/fchart.naver?code=${codeOf(symbol)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          네이버 증권에서 그래프 열기
        </a>
        <a
          href={`https://kr.tradingview.com/symbols/${symbol.replace(':', '-')}/`}
          target="_blank"
          rel="noopener noreferrer"
        >
          TradingView에서 열기
        </a>
      </div>

      <form onSubmit={handleSubmit}>
        <label htmlFor="check-price">지금 1주에 얼마인가요? (원)</label>
        <input
          id="check-price"
          className="line-input written"
          inputMode="numeric"
          autoComplete="off"
          enterKeyHint="done"
          placeholder="그래프에서 본 가격"
          value={withCommas(text)}
          onChange={(event) => {
            setText(digitsOf(event.target.value))
          }}
        />
        <button className="button" type="submit" disabled={!(price > 0)}>
          확인
        </button>
      </form>

      <div ref={resultRef} className="check-result">
        <div role="status">
          {gain && (
            <>
              <p className={`check-gain ${directionOf(Math.round(gain.profit))}`}>
                {formatSignedWon(gain.profit)} {formatPercent(gain.ratio)}
              </p>
              <p>{movedText(average, price)}</p>
            </>
          )}
        </div>
        {shown && (
          <Link className="sell-link" to={`${pathOf(symbol)}?side=sell`} state={shown}>
            이 가격으로 팔러 가기
            <PenCircle />
          </Link>
        )}
      </div>

      <footer>
        <button ref={nextRef} className="button" type="button" onClick={onNext}>
          {nextName ? `다음: ${nextName}` : '다 봤어요'}
        </button>
      </footer>
    </>
  )
}

interface Props {
  notebook: Notebook
  holdings: Holding[]
  /** 처음에 볼 종목 */
  first: string
  onClose: () => void
}

/**
 * 내 주식에서 바로 뜨는 창. 표에 나오지 않는 국내 주식에 쓴다. 그래프를 보고 지금 가격을 적으면 얼마나 올랐는지 알려 주고,
 * 그 가격을 그대로 파는 쪽지로 가져간다. 여러 종목을 가졌으면 이어서 본다.
 */
export function PriceCheck({ notebook, holdings, first, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [symbol, setSymbol] = useState(first)
  const index = holdings.findIndex((holding) => holding.symbol === symbol)
  const holding = holdings[index]
  const before = holdings[index - 1]
  const after = holdings[index + 1]

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (!dialog.open) dialog.showModal()
    dialog.scrollTop = 0
    // 터치 화면에서는 자판이 그래프를 가리므로 칸을 직접 누를 때까지 기다린다.
    const isMouse = window.matchMedia('(pointer: fine)').matches
    dialog
      .querySelector<HTMLElement>(isMouse ? '#check-price' : 'h2')
      ?.focus({ preventScroll: true })
    // eslint-disable-next-line react/exhaustive-effect-dependencies -- 종목을 넘길 때마다 다시 맞춘다
  }, [symbol])

  if (!holding) return null
  const name = nameOf(notebook, symbol)

  return (
    <dialog
      ref={ref}
      className="price-check"
      aria-label={`${name}, 얼마나 올랐을까?`}
      onClose={onClose}
      onClick={(event) => {
        // 창 바깥의 어두운 곳을 누르면 닫는다.
        if (event.target === event.currentTarget) event.currentTarget.close()
      }}
    >
      <div>
        <header>
          <h2 tabIndex={-1}>
            {name}{' '}
            {codeOf(symbol) !== name && <small className="stock-code">{codeOf(symbol)}</small>}
          </h2>
          {holdings.length > 1 && (
            <p>
              {before && (
                <button
                  className="text-button"
                  type="button"
                  onClick={() => {
                    setSymbol(before.symbol)
                  }}
                >
                  이전
                </button>
              )}
              <span>
                {index + 1} / {holdings.length}
              </span>
            </p>
          )}
          <button
            className="check-close"
            type="button"
            aria-label="닫기"
            onClick={() => {
              ref.current?.close()
            }}
          >
            ×
          </button>
        </header>
        <Check
          key={symbol}
          holding={holding}
          nextName={after && nameOf(notebook, after.symbol)}
          onNext={() => {
            if (after) setSymbol(after.symbol)
            else ref.current?.close()
          }}
        />
      </div>
    </dialog>
  )
}
