import { directionOf, formatPercent } from '../game/format'

interface Props {
  ratio: number
  /** 비율 앞에 함께 적을 금액 */
  amount?: string
}

/** 오르면 빨간펜, 내리면 파란펜 */
export function Change({ ratio, amount }: Props) {
  const direction = directionOf(Math.round(ratio * 1000))
  return (
    <span className={`pen ${direction}`}>
      {amount && `${amount} `}
      {formatPercent(ratio)}
    </span>
  )
}
