import { type SyntheticEvent, useState } from 'react'
import { Link, useNavigate } from 'react-router'

import { NAME_MAX } from '../notebook/records'
import { openNotebook, useNotebook } from '../notebook/store'

export default function Cover() {
  const notebook = useNotebook()
  const navigate = useNavigate()
  const [name, setName] = useState(notebook.name)
  const [problem, setProblem] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  const count = notebook.records.length

  const open = async () => {
    setIsBusy(true)
    const reply = await openNotebook(name.trim())
    setIsBusy(false)
    if ('problem' in reply) setProblem(reply.problem)
    else void navigate('/market')
  }

  const handleSubmit = (event: SyntheticEvent) => {
    event.preventDefault()
    void open()
  }

  return (
    <main className="cover-page">
      <form id="open-notebook" className="cover-intro" onSubmit={handleSubmit}>
        <h1>
          주식, 공책에
          <br />
          먼저 써 보세요
        </h1>
        <p>
          진짜 그래프를 보고, 가상의 돈으로 사고판 가격과 이유를 직접 적는 공책입니다. 적을수록 내가
          언제 잘하는지 보입니다.
        </p>
        <button className="button" type="submit" disabled={isBusy}>
          {count > 0 ? '이어서 쓰기' : '공책 펴기'}
        </button>
        <p className="cover-progress" role="status">
          {problem}
        </p>
        <p className="cover-progress">
          {count > 0 && `지금까지 ${String(count)}번 적었어요. `}
          <Link to="/practice">지어낸 시세로 연습하기</Link>{' '}
          <Link to="/settings">쓰던 공책 열기</Link>
        </p>
      </form>

      <div className="cover">
        <p className="cover-title">공책 주식</p>
        <svg className="cover-drawing" viewBox="0 0 320 150" aria-hidden="true">
          <polyline points="14,96 32,84 50,92 68,70 86,78 104,104 122,128 140,112 158,118 176,88 194,94 212,62 230,70 248,40 266,24 284,44 306,36" />
          <circle className="low" cx="122" cy="128" r="11" />
          <circle className="high" cx="266" cy="24" r="11" />
        </svg>
        <div className="cover-label">
          <label>
            <span>이름</span>
            <input
              form="open-notebook"
              value={name}
              maxLength={NAME_MAX}
              placeholder="여기에 써 주세요"
              autoComplete="nickname"
              onChange={(event) => {
                setName(event.target.value)
              }}
            />
          </label>
          <p>
            <span>과목</span>
            <span className="written">모의투자</span>
          </p>
        </div>
      </div>
    </main>
  )
}
