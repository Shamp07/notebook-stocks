import { Link } from 'react-router'

import { Change } from '../components/Change'
import { formatNumber } from '../lib/format'
import { readLedger } from '../notebook/records'
import { type Group, review } from '../notebook/stats'
import { useNotebook } from '../notebook/store'
import { hiddenMeta } from '../lib/seo'
import type { Route } from './+types/_paper.review'

export const meta: Route.MetaFunction = () => hiddenMeta('돌아보기')

/** 이보다 적으면 우연일 수 있어 한 줄 평을 하지 않는다. */
const ENOUGH = 3

function winRate({ wins, count }: Group): string {
  return `${String(Math.round((wins / count) * 100))}%`
}

function lengthOf(days: number): string {
  if (days >= 1) return `${formatNumber(days)}일`
  return days * 24 >= 1 ? `${formatNumber(days * 24)}시간` : `${formatNumber(days * 1440)}분`
}

function GroupTable({ title, head, groups }: { title: string; head: string; groups: Group[] }) {
  return (
    <section>
      <h2>{title}</h2>
      <table className="ledger">
        <thead>
          <tr>
            <th scope="col">{head}</th>
            <th scope="col">거래</th>
            <th scope="col">번 비율</th>
            <th scope="col">평균 수익률</th>
          </tr>
        </thead>
        <tbody>
          {groups.map((group) => (
            <tr key={group.label}>
              <th scope="row">{group.label}</th>
              <td>{group.count}번</td>
              <td>{winRate(group)}</td>
              <td>
                <Change ratio={group.average} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

export default function Review() {
  const { closings } = readLedger(useNotebook())

  if (closings.length === 0) {
    return (
      <>
        <h1>돌아보기</h1>
        <div className="empty">
          <p className="written">아직 판 주식이 없다.</p>
          <p>사고판 기록이 한 번이라도 끝나면, 어떤 이유로 샀을 때 벌었는지 보여 드려요.</p>
          <Link className="button" to="/market">
            그래프 보러 가기
          </Link>
        </div>
      </>
    )
  }

  const { total, averageDays, byReason, byWeekday, byHour } = review(closings)
  const known = byReason.filter(({ count }) => count >= ENOUGH)
  const best = known[0]
  const worst = known.at(-1)

  return (
    <>
      <h1>돌아보기</h1>
      <dl className="form-lines totals">
        <div>
          <dt>끝난 거래</dt>
          <dd>{total.count}번</dd>
        </div>
        <div>
          <dt>번 비율</dt>
          <dd>{winRate(total)}</dd>
        </div>
        <div>
          <dt>평균 수익률</dt>
          <dd>
            <Change ratio={total.average} />
          </dd>
        </div>
        <div>
          <dt>평균 가지고 있던 기간</dt>
          <dd>{lengthOf(averageDays)}</dd>
        </div>
      </dl>

      {best && worst && best !== worst && (
        <p className="review-line written">
          “{best.label}” 샀을 때 가장 잘했고, “{worst.label}” 샀을 때 가장 아쉬웠다.
        </p>
      )}

      <GroupTable title="산 이유" head="이유" groups={byReason} />
      <GroupTable title="산 요일" head="요일" groups={byWeekday} />
      <GroupTable title="산 시간" head="시간" groups={byHour} />
      <p className="footnote">
        산 기록 하나와 판 기록 하나를 짝지어 셉니다. 먼저 산 것부터 판 것으로 봅니다. 거래가 적을
        때는 우연일 수 있습니다.
      </p>
    </>
  )
}
