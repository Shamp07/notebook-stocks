import { formatMoney, formatShares, formatWon } from '../lib/format'
import { type TradeRecord, wonOf } from './records'
import { currencyOf } from './stocks'

/** "14주를 980,000원에 샀다 (1주 70,000원)" */
export function TradeText({
  record,
}: {
  record: Pick<TradeRecord, 'symbol' | 'side' | 'price' | 'rate' | 'quantity'>
}) {
  const isBuy = record.side === 'buy'
  return (
    <>
      {formatShares(record.quantity)}주를 {formatWon(wonOf(record))}에{' '}
      <strong className={`pen ${isBuy ? 'up' : 'down'}`}>{isBuy ? '샀다' : '팔았다'}</strong>{' '}
      <small className="unit-price">
        1주 {formatMoney(record.price, currencyOf(record.symbol))}
      </small>
    </>
  )
}
