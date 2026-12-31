import { Link } from 'react-router'

import { pageMeta } from '../lib/seo'
import type { Route } from './+types/_paper.privacy'

export const meta: Route.MetaFunction = () =>
  pageMeta({
    title: '개인정보 안내 - 공책 주식',
    description:
      '공책 주식이 무엇을 저장하고, 어디에 두고, 언제 지우는지 알려 드립니다. 회원가입이 없어 전화번호나 메일 주소를 받지 않습니다.',
    path: '/privacy',
  })

const stored = [
  {
    what: '이름(별명)',
    why: '공책, 순위, 뉴스, 라운지에 보여 줘요. 쓰지 않아도 돼요.',
    until: '바꾸거나 공책을 지울 때까지',
  },
  {
    what: '적은 거래와 이유, 추가한 종목',
    why: '손익, 순위, 뉴스를 계산하고 다른 기기에서도 볼 수 있게 해요.',
    until: '되돌리거나 공책을 지울 때까지',
  },
  {
    what: '공책 번호와 열쇠',
    why: '공책의 주인인지 확인해요. 열쇠는 되돌릴 수 없게 바꾼 값만 저장해요.',
    until: '공책을 지울 때까지. 번호는 다시 쓰이지 않도록 남겨요.',
  },
  {
    what: '댓글, 라운지의 글, 하트, 신고',
    why: '다른 사람과 함께 보고, 문제가 있는 글을 가려요.',
    until: '지우거나 공책을 지울 때까지. 라운지는 3,000개쯤을 넘으면 오래된 글부터 지워져요.',
  },
  {
    what: '접속 주소(IP)를 바꾼 값',
    why: '한곳에서 공책을 끝없이 만드는 것을 막아요. 주소 그대로는 저장하지 않고, 요청 수를 세는 몇 분 동안만 기억해요.',
    until: '하루. 다음 날 누군가 새 공책을 만들 때 지워져요.',
  },
]

export default function Privacy() {
  return (
    <article className="notice">
      <h1>개인정보 안내</h1>
      <p>
        2026년 12월 31일부터 이렇게 해요. 회원가입이 없어{' '}
        <strong>실명, 전화번호, 메일 주소를 받지 않아요.</strong> 이름과 글에도 적지 말아 주세요.
      </p>

      <section>
        <h2>저장하는 것</h2>
        <dl className="notice-list">
          {stored.map(({ what, why, until }) => (
            <div key={what}>
              <dt>{what}</dt>
              <dd>{why}</dd>
              <dd>
                <span>언제까지</span> {until}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section>
        <h2>이 브라우저에만 두는 것</h2>
        <p>
          공책의 코드와 사본, 직접 본 가격과 수익률, 연습장, 따라 하기를 어디까지 했는지는
          브라우저의 저장소에 두고 광고나 추적에 쓰지 않아요. 브라우저의 사이트 데이터를 지우면 함께
          지워지니, 코드를 먼저 적어 두세요.
        </p>
      </section>

      <section>
        <h2>다른 곳과 주고받는 것</h2>
        <ul>
          <li>
            <strong>Amazon Web Services:</strong> 위에 적은 것을 서울에 있는 데이터베이스에 맡겨
            둬요.
          </li>
          <li>
            <strong>Vercel:</strong> 사이트를 띄워 줘요. 접속 주소와 시각 같은 접속 기록이 잠시
            남아요.
          </li>
          <li>
            <strong>TradingView:</strong> 그래프와 수익률 표를 볼 때 브라우저가 직접 접속해요. 표를
            계산하는 데 필요한 종목, 수량, 산 가격으로 만든 식이 함께 가고, 이름과 코드는 가지
            않아요. 그쪽에서 쿠키를 쓸 수 있어요.
          </li>
          <li>
            <strong>shamp.kr:</strong> 오른쪽 위의 뱃지를 불러와요.
          </li>
        </ul>
        <p>파는 일은 없어요. 법에 따라 내야 할 때가 아니면 다른 사람에게 주지 않아요.</p>
      </section>

      <section>
        <h2>보고, 고치고, 지우기</h2>
        <p>
          저장한 것은 공책에서 모두 보이고, 이름은 <Link to="/settings">설정</Link>에서 바꿔요.
          설정의 <strong>공책 지우기</strong>를 누르면 거래, 이름, 댓글, 라운지의 글, 하트, 신고가
          곧바로 지워지고 되돌릴 수 없어요. 열쇠를 잃어버린 공책은 주인인지 확인할 수 없어 지워
          드리기 어려워요.
        </p>
      </section>

      <section>
        <h2>물어볼 곳</h2>
        <p>
          운영자의 블로그 <a href="https://shamp.kr">shamp.kr</a>로 알려 주세요. 이 안내가 바뀌면 이
          쪽에 새 날짜와 함께 적어요. 함께 지킬 것은 <Link to="/terms">이용 안내</Link>에 있어요.
        </p>
      </section>
    </article>
  )
}
