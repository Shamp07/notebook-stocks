import { useEffect, useState } from 'react'
import { Link } from 'react-router'

import { type Rank, readRanks, TOP } from '../notebook/ranking'
import { lastWrittenAt, useAccount, useMyId, useNotebook } from '../notebook/store'
import { formatSignedWon } from '../lib/format'
import { InfoTip } from './InfoTip'

/** 판 거래로 가장 많이 번 사람들 */
export function Ranking() {
  const notebook = useNotebook()
  const { isImported, isOwner, waiting } = useAccount()
  const [ranks, setRanks] = useState<Rank[] | null>()
  const mine = useMyId()

  // 내 공책이 바뀌면 순위도 바뀌었을 수 있다.
  useEffect(() => {
    const controller = new AbortController()
    // 내가 적은 뒤에는 Vercel이 몇 초 동안 돌려 쓰는 답 대신 새것을 읽는다.
    const written = lastWrittenAt()
    fetch(written ? `/api/ranking?after=${String(written)}` : '/api/ranking', {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status))
        setRanks(readRanks(await response.json()))
      })
      .catch(() => {
        if (!controller.signal.aborted) setRanks((current) => current ?? null)
      })
    return () => {
      controller.abort()
    }
    // eslint-disable-next-line react/exhaustive-effect-dependencies -- 공책이 바뀐 것을 신호로만 쓴다
  }, [notebook])

  return (
    <section className="ranking" data-nosnippet aria-labelledby="ranking-title">
      <div className="tip-row">
        <h2 id="ranking-title">순위 TOP {TOP}</h2>
        <InfoTip label="순위를 매기는 방법">
          모두 1,000만 원으로 시작해, 판 거래로 번 돈으로 매겨요. 가격은 각자 적은 것이라, 실제
          가격과 많이 다른 거래는 운영자가 순위에서 뺄 수 있어요.
        </InfoTip>
      </div>
      {ranks === undefined && <p>불러오고 있어요.</p>}
      {ranks === null && <p>순위를 불러오지 못했어요.</p>}
      {ranks?.length === 0 && <p>아직 아무도 없어요. 주식을 팔아 이익이 나면 여기에 올라요.</p>}
      {ranks && ranks.length > 0 && (
        <ol>
          {ranks.map(({ id, name, profit }) => (
            <li key={id} className={id === mine ? 'mine' : ''}>
              <span className="ranking-name">
                {/* 운영자는 이름을 눌러 그 사람의 거래를 확인한다. */}
                {isOwner ? (
                  <Link to={`/check?id=${id}`}>
                    <strong>{name || '이름 없음'}</strong>
                  </Link>
                ) : (
                  <strong>{name || '이름 없음'}</strong>
                )}
                <small>{id === mine ? '나' : id}</small>
              </span>
              <span className="pen up">{formatSignedWon(profit)}</span>
            </li>
          ))}
        </ol>
      )}
      {!notebook.name && ranks?.some(({ id }) => id === mine) && (
        <p>
          순위에 올랐어요! <Link to="/settings">보여 줄 이름 쓰기</Link>
        </p>
      )}
      {isOwner && (
        <p>
          <Link to="/check">거래와 신고 확인하기</Link>
          {waiting > 0 && <strong className="up"> 신고 {waiting}건</strong>}
        </p>
      )}
      {isImported && <p>내 공책에는 서버에 저장하기 전 기록이 있어 순위에 들어가지 않아요.</p>}
    </section>
  )
}
