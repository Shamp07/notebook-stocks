import { Link } from 'react-router'

interface Props {
  isMissing: boolean
  /** 개발 중에만 보여 줄 오류 내용 */
  detail?: string | undefined
}

export function LostPage({ isMissing, detail }: Props) {
  return (
    <main className="sheet lost">
      <h1>{isMissing ? '이 쪽은 찢어졌어요' : '글씨가 번졌어요'}</h1>
      <p>
        {isMissing
          ? '주소에 맞는 쪽이 없습니다. 종목에서 다시 찾아보세요.'
          : '화면을 그리다 문제가 생겼습니다. 새로고침해도 기록은 그대로 남아 있습니다.'}
      </p>
      <Link className="button" to="/market">
        종목 보러 가기
      </Link>
      {detail && <pre>{detail}</pre>}
    </main>
  )
}
