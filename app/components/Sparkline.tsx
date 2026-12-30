import { directionOf } from '../game/format'

export function Sparkline({ values }: { values: number[] }) {
  const min = Math.min(...values)
  const span = Math.max(...values) - min || 1
  const points = values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * 100
      return `${x.toFixed(1)},${(30 - ((value - min) / span) * 28 - 1).toFixed(1)}`
    })
    .join(' ')
  const direction = directionOf((values.at(-1) ?? 0) - (values[0] ?? 0))

  return (
    <svg
      className={`sparkline ${direction}`}
      viewBox="0 0 100 30"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <polyline points={points} />
    </svg>
  )
}
