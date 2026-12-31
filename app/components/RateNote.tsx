import { directionOf } from '../lib/format'
import { formatRate, type Rate } from '../notebook/exchange'

const words = {
  up: { arrow: '▲', text: '올랐어요' },
  down: { arrow: '▼', text: '내렸어요' },
}

function agoOf(hours: number): string {
  return hours < 24 ? `${String(hours)}시간 전` : `${String(Math.floor(hours / 24))}일 전`
}

/** 지갑 오른쪽에 적는 지금 환율과, 바로 앞 환율보다 얼마나 움직였는지 */
export function RateNote({ rate: { won, before } }: { rate: Rate }) {
  // 0.01%보다 적게 움직였으면 그대로라고 한다.
  const percent = before ? Math.round((won / before.won - 1) * 10_000) / 100 : 0
  const direction = directionOf(percent)

  return (
    <div className="rate-note">
      <p>
        <span>1달러</span> <strong className="written">{formatRate(won)}</strong>
      </p>
      {before && (
        <p>
          {agoOf(before.hoursAgo)}
          {direction === 'flat' ? (
            '과 같아요'
          ) : (
            <>
              보다{' '}
              <strong className={direction}>
                <span aria-hidden="true">{words[direction].arrow} </span>
                {Math.abs(percent).toFixed(2)}%
                <span className="visually-hidden"> {words[direction].text}</span>
              </strong>
            </>
          )}
        </p>
      )}
    </div>
  )
}
