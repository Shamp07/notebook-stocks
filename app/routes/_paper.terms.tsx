import { Link } from 'react-router'

import { pageMeta } from '../lib/seo'
import { HIDE_AT } from '../notebook/comments'
import { NEWS_PROFIT } from '../notebook/news'
import type { Route } from './+types/_paper.terms'

export const meta: Route.MetaFunction = () =>
  pageMeta({
    title: '이용 안내 - 공책 주식',
    description:
      '공책 주식은 가상의 돈으로 연습하는 무료 모의투자입니다. 시세와 순위를 보는 법, 함께 지킬 것, 신고된 글을 다루는 방법을 알려 드립니다.',
    path: '/terms',
  })

export default function Terms() {
  return (
    <article className="notice">
      <h1>이용 안내</h1>
      <p>2026년 12월 31일부터 이렇게 해요. 공책을 펴면 이 안내에 동의한 것으로 봐요.</p>

      <section>
        <h2>모의투자 연습용이에요</h2>
        <ul>
          <li>지갑의 돈은 모두 가상이에요. 진짜 돈을 넣거나 뺄 수 없고, 상금이나 보상도 없어요.</li>
          <li>
            특정 주식을 사거나 팔라고 권하지 않아요. 여기에서 본 것으로 진짜 투자를 해서 생긴 결과는
            책임지지 않아요.
          </li>
          <li>무료예요. 회원가입도 없어요.</li>
        </ul>
      </section>

      <section>
        <h2>시세와 손익은 참고만 해 주세요</h2>
        <ul>
          <li>
            그래프와 수익률 표는 TradingView의 위젯이 보여 줘요. 미국 주식은 15분쯤 늦고, 틀리거나
            멈출 수 있어요.
          </li>
          <li>환율은 한 시간에 한 번 받아 와요. 은행에서 바꾸는 환율과는 달라요.</li>
          <li>거래 가격은 각자 적은 것이에요. 수수료와 세금은 계산하지 않아요.</li>
        </ul>
      </section>

      <section>
        <h2>순위와 뉴스</h2>
        <ul>
          <li>
            순위는 판 거래로 번 돈으로 매겨요. 한 번에 {NEWS_PROFIT / 10_000}만 원 이상 벌면 뉴스에
            실려요. 이때 이름, 공책 번호, 종목, 산 돈과 번 돈이 모두에게 보여요.
          </li>
          <li>
            실제 가격과 많이 다르게 적은 거래는 운영자가 확인하고 순위와 뉴스에서 뺄 수 있어요. 그
            사람의 공책은 바뀌지 않아요.
          </li>
        </ul>
      </section>

      <section>
        <h2>라운지와 댓글에서 지킬 것</h2>
        <p>이런 글은 남기지 말아 주세요. 운영자가 지울 수 있어요.</p>
        <ul>
          <li>욕설, 혐오, 괴롭힘, 음란한 글</li>
          <li>광고, 투자 모임이나 리딩방 권유, 특정 종목을 사거나 팔라고 부추기는 글</li>
          <li>나나 다른 사람의 실명, 연락처, 계좌 같은 개인정보</li>
          <li>남의 글이나 그림을 허락 없이 옮긴 글, 거짓으로 남을 속이는 글</li>
          <li>같은 글을 되풀이하거나 프로그램으로 한꺼번에 올리는 일</li>
        </ul>
        <p>
          남의 글 옆의 <strong>신고</strong>를 누르면 운영자에게 전해져요. {HIDE_AT}명이 신고한 글은
          운영자가 볼 때까지 가려지고, 문제가 없으면 다시 보여요. 거듭 어기면 그 공책으로는 글을 쓸
          수 없고, 이름도 순위와 뉴스에서 가려져요.
        </p>
      </section>

      <section>
        <h2>코드는 스스로 지켜 주세요</h2>
        <p>
          공책을 여는 열쇠는 코드 하나뿐이에요. 열쇠를 아는 사람은 누구나 그 공책을 열 수 있고,
          잃어버리면 운영자도 찾아 드릴 수 없어요.
        </p>
      </section>

      <section>
        <h2>멈추거나 바뀔 수 있어요</h2>
        <p>
          혼자 만들어 운영하는 곳이라 예고 없이 바뀌거나 멈출 수 있고, 기록이 사라질 수도 있어요.
          너무 잦은 요청은 잠시 막아요. 이 안내가 바뀌면 이 쪽에 새 날짜와 함께 적어요.
        </p>
      </section>

      <p>
        무엇을 저장하는지는 <Link to="/privacy">개인정보 안내</Link>에 있어요.
      </p>
    </article>
  )
}
