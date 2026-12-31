import { Link } from 'react-router'

import { codeOf, defaultStocks, marketOf, pathOf } from '../notebook/stocks'

const steps = [
  {
    title: '그래프를 봅니다',
    text: '미국 주식은 공책 안에서, 국내 주식은 새 창에서 실제 그래프를 봅니다.',
  },
  {
    title: '가격과 이유를 적습니다',
    text: '가상의 돈 1,000만 원으로 얼마어치를 왜 사는지 적습니다. 몇 주인지는 공책이 계산합니다.',
  },
  {
    title: '팔고 돌아봅니다',
    text: '팔면 손익이 적힙니다. 산 이유, 요일, 시간별로 언제 잘했는지 봅니다.',
  },
]

const questions = [
  {
    question: '돈이 드나요?',
    answer: '무료입니다. 지갑의 돈은 가상이고, 진짜 돈을 넣거나 뺄 수 없습니다.',
  },
  {
    question: '회원가입을 해야 하나요?',
    answer:
      '아니요. 공책을 펴면 코드가 하나 생깁니다. 다른 기기에서는 그 코드로 같은 공책을 엽니다.',
  },
  {
    question: '미국 주식도 모의투자할 수 있나요?',
    answer:
      '네. 원으로 적으면 환율로 바꿔 소수점까지 몇 주인지 계산합니다. 목록에 없는 종목은 코드로 추가합니다.',
  },
  {
    question: '가격이 저절로 들어오나요?',
    answer:
      '아니요. 그래프에서 본 가격을 직접 적습니다. 손으로 적으면서 왜 사고파는지 한 번 더 생각하는 공책입니다.',
  },
]

const markets = [
  { id: 'kr', label: '국내 주식' },
  { id: 'us', label: '미국 주식' },
]

/** 표지 아래의 설명. 처음 온 사람과 검색 로봇이 무엇을 하는 곳인지 읽는다. */
export function CoverGuide() {
  return (
    <div className="cover-guide">
      <section>
        <h2>모의투자 공책은 이렇게 써요</h2>
        <ol className="guide-steps">
          {steps.map(({ title, text }) => (
            <li key={title}>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>
      <section>
        <h2>자주 묻는 것</h2>
        <dl className="guide-questions">
          {questions.map(({ question, answer }) => (
            <div key={question}>
              <dt>{question}</dt>
              <dd>{answer}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section>
        <h2>바로 펼 수 있는 종목</h2>
        {markets.map(({ id, label }) => (
          <div key={id} className="guide-stocks">
            <h3>{label}</h3>
            <ul>
              {defaultStocks
                .filter(({ symbol }) => marketOf(symbol) === id)
                .map(({ symbol, name }) => (
                  <li key={symbol}>
                    <Link to={pathOf(symbol)}>
                      {name} {codeOf(symbol) !== name && <small>{codeOf(symbol)}</small>}
                    </Link>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </section>
    </div>
  )
}
