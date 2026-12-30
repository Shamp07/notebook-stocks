import { type PointerEvent, useEffect, useRef, useState } from 'react'

import { directionOf, formatNumber } from '../game/format'

export interface ChartNote {
  index: number
  text: string
  tone: 'up' | 'down'
}

interface Props {
  values: number[]
  labelOf: (index: number) => string
  /** 화면을 볼 수 없는 사람에게 읽어 줄 요약 */
  summary: string
  notes?: ChartNote[]
}

const HEIGHT = 300
const PAD = { top: 28, right: 14, bottom: 30, left: 14 }

function niceStep(span: number): number {
  const rough = span / 4
  const power = 10 ** Math.floor(Math.log10(rough))
  const factor = [1, 2, 5, 10].find((item) => item * power >= rough) ?? 10
  return Math.max(1, factor * power)
}

/** 모눈종이 위에 펜으로 그린 꺾은선그래프 */
export function PenChart({ values, labelOf, summary, notes = [] }: Props) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [pointed, setPointed] = useState<number | null>(null)

  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const observer = new ResizeObserver(() => {
      setWidth(box.clientWidth)
    })
    observer.observe(box)
    return () => {
      observer.disconnect()
    }
  }, [])

  const low = Math.min(...values)
  const high = Math.max(...values)
  const step = niceStep(high - low || high * 0.1)
  const min = Math.floor(low / step) * step
  const max = Math.max(min + step, Math.ceil(high / step) * step)
  const ticks = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => min + i * step)

  const last = values.length - 1
  const axisWidth = formatNumber(max).length * 9 + 12
  const right = Math.max(0, width - PAD.right - axisWidth)
  const xOf = (index: number) => PAD.left + (index / Math.max(1, last)) * (right - PAD.left)
  const yOf = (value: number) =>
    PAD.top + ((max - value) / (max - min)) * (HEIGHT - PAD.top - PAD.bottom)

  const path = values
    .map((value, i) => `${i ? 'L' : 'M'}${xOf(i).toFixed(1)} ${yOf(value).toFixed(1)}`)
    .join('')
  const direction = directionOf((values[last] ?? 0) - (values[0] ?? 0))
  const pointedIndex = pointed === null ? null : Math.min(pointed, last)
  const pointedValue = pointedIndex === null ? undefined : values[pointedIndex]

  const handleMove = (event: PointerEvent<HTMLDivElement>) => {
    const x = event.clientX - event.currentTarget.getBoundingClientRect().left
    const index = Math.round(((x - PAD.left) / (right - PAD.left)) * last)
    setPointed(Math.min(last, Math.max(0, index)))
  }

  return (
    <div
      ref={boxRef}
      className="chart"
      style={{ height: HEIGHT }}
      onPointerMove={handleMove}
      onPointerDown={handleMove}
      onPointerLeave={() => {
        setPointed(null)
      }}
    >
      {width > 0 && (
        <svg width={width} height={HEIGHT} role="img" aria-label={summary}>
          {ticks.map((tick) => (
            <g key={tick}>
              <line className="chart-line" x1={PAD.left} x2={right} y1={yOf(tick)} y2={yOf(tick)} />
              <text className="chart-label" x={right + 10} y={yOf(tick) + 4}>
                {formatNumber(tick)}
              </text>
            </g>
          ))}
          <text className="chart-label" x={PAD.left} y={HEIGHT - 8}>
            {labelOf(0)}
          </text>
          <text className="chart-label" x={right} y={HEIGHT - 8} textAnchor="end">
            {labelOf(last)}
          </text>
          <path
            key={`${String(values.length)}:${String(values[0])}:${String(values[last])}`}
            className={`chart-pen ${direction}`}
            d={path}
            pathLength={1}
          />
          {notes.map((note) => {
            const x = xOf(note.index)
            const y = yOf(values[note.index] ?? min)
            const above = note.tone === 'up' ? y < HEIGHT - 70 : y < 60
            return (
              <g key={`${note.tone}${String(note.index)}`} className={`chart-note ${note.tone}`}>
                <circle cx={x} cy={y} r="7" />
                <text
                  x={x}
                  y={above ? y + 25 : y - 13}
                  textAnchor={x > right - 24 ? 'end' : 'middle'}
                >
                  {note.text}
                </text>
              </g>
            )
          })}
          {pointedIndex !== null && pointedValue !== undefined && (
            <g className="chart-pointer">
              <line
                x1={xOf(pointedIndex)}
                x2={xOf(pointedIndex)}
                y1={PAD.top}
                y2={HEIGHT - PAD.bottom}
              />
              <circle cx={xOf(pointedIndex)} cy={yOf(pointedValue)} r="4" />
              <text
                x={Math.min(right - 70, Math.max(PAD.left + 70, xOf(pointedIndex)))}
                y={16}
                textAnchor="middle"
              >
                {labelOf(pointedIndex)} {formatNumber(pointedValue)}원
              </text>
            </g>
          )}
        </svg>
      )}
    </div>
  )
}
