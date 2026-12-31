import { type SyntheticEvent, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'

import { formatCode, formatKey, readCode } from '../notebook/code'
import { startGuide } from '../notebook/guide'
import { NAME_MAX } from '../notebook/records'
import { eraseNotebook, send, switchNotebook, useAccount, useNotebook } from '../notebook/store'
import { hiddenMeta } from '../lib/seo'
import type { Route } from './+types/_paper.settings'

export const meta: Route.MetaFunction = () => hiddenMeta('설정')

function NameForm({ name }: { name: string }) {
  const [text, setText] = useState(name)
  const [message, setMessage] = useState('')
  const [isBusy, setIsBusy] = useState(false)

  const save = async () => {
    setIsBusy(true)
    const reply = await send({ type: 'rename', name: text })
    setMessage('problem' in reply ? reply.problem : '이름을 바꿨어요.')
    setIsBusy(false)
  }

  const handleSubmit = (event: SyntheticEvent) => {
    event.preventDefault()
    void save()
  }

  return (
    <form onSubmit={handleSubmit}>
      <h2>
        <label htmlFor="name">이름</label>
      </h2>
      <p>
        순위, 뉴스, 라운지에 보이는 이름이에요. 다른 사람과 같아도 돼요. 실명이나 연락처는 쓰지
        마세요.
      </p>
      <div className="setting-line">
        <input
          id="name"
          className="line-input written"
          value={text}
          maxLength={NAME_MAX}
          autoComplete="nickname"
          onChange={(event) => {
            setText(event.target.value)
            setMessage('')
          }}
        />
        <button className="button" type="submit" disabled={isBusy || text.trim() === name}>
          바꾸기
        </button>
      </div>
      <p role="status">{message}</p>
    </form>
  )
}

function MyCode({ text }: { text: string }) {
  const code = readCode(text)
  const [isShown, setIsShown] = useState(false)
  const [message, setMessage] = useState('')

  if (!code) {
    return (
      <section>
        <h2>내 코드</h2>
        <p>표지에서 공책을 펴거나 첫 거래를 적으면 만들어져요.</p>
      </section>
    )
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(formatCode(code))
      setMessage('복사했어요. 나만 보는 곳에 붙여 두세요.')
    } catch {
      setIsShown(true)
      setMessage('복사하지 못했어요. 위의 번호와 열쇠를 적어 두세요.')
    }
  }

  return (
    <section data-guide-target="code">
      <h2>내 코드</h2>
      <p>
        다른 기기에서 이 공책을 열 때 써요. 열쇠를 아는 사람은 누구나 이 공책에 적을 수 있고,
        <strong> 잃어버리면 다시 찾을 수 없어요.</strong>
      </p>
      <dl className="form-lines code-lines">
        <div>
          <dt>번호 (모두에게 보여요)</dt>
          <dd>{code.id}</dd>
        </div>
        <div>
          <dt>열쇠 (나만 알아야 해요)</dt>
          <dd>{isShown ? formatKey(code.key) : '●●●●'}</dd>
        </div>
      </dl>
      <div className="setting-actions">
        <button className="button" type="button" onClick={() => void copy()}>
          코드 복사하기
        </button>
        <button
          className="text-button"
          type="button"
          onClick={() => {
            setIsShown(!isShown)
          }}
        >
          {isShown ? '열쇠 가리기' : '열쇠 보기'}
        </button>
      </div>
      <p role="status">{message}</p>
    </section>
  )
}

function SwitchForm({ hasNotebook }: { hasNotebook: boolean }) {
  const [text, setText] = useState('')
  const [message, setMessage] = useState('')
  const [isBusy, setIsBusy] = useState(false)

  const change = async () => {
    setIsBusy(true)
    const reply = await switchNotebook(text)
    if ('problem' in reply) setMessage(reply.problem)
    else {
      setText('')
      setMessage(`${reply.notebook.name || '이름 없는'} 공책을 열었어요.`)
    }
    setIsBusy(false)
  }

  const handleSubmit = (event: SyntheticEvent) => {
    event.preventDefault()
    void change()
  }

  return (
    <form onSubmit={handleSubmit}>
      <h2>
        <label htmlFor="code">다른 기기에서 쓰던 공책 열기</label>
      </h2>
      <p>
        그 기기의 설정에서 복사한 코드를 넣어 주세요.
        {hasNotebook && ' 지금 공책으로 돌아오려면 위의 내 코드가 있어야 하니 먼저 적어 두세요.'}
      </p>
      <div className="setting-line">
        <input
          id="code"
          className="line-input"
          value={text}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="K7M2QX-ABCD-EFGH-JKMN-PQRS"
          onChange={(event) => {
            setText(event.target.value)
            setMessage('')
          }}
        />
        <button className="button" type="submit" disabled={isBusy || text.trim() === ''}>
          열기
        </button>
      </div>
      <p role="status">{message}</p>
    </form>
  )
}

function Reset({ count }: { count: number }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [message, setMessage] = useState('')

  const reset = async () => {
    ref.current?.close()
    const reply = await send({ type: 'reset' })
    setMessage(
      'problem' in reply ? reply.problem : '처음으로 되돌렸어요. 지갑에 1,000만 원이 있어요.',
    )
  }

  return (
    <section>
      <h2>처음으로 되돌리기</h2>
      <p>
        적은 거래를 모두 지우고 1,000만 원으로 다시 시작해요. 이름, 코드, 추가한 종목, 남긴 글은
        그대로 두고 순위에서는 빠져요.
      </p>
      <div className="setting-actions">
        <button
          className="button danger"
          type="button"
          onClick={() => {
            ref.current?.showModal()
          }}
        >
          처음으로 되돌리기
        </button>
      </div>
      <p role="status">{message}</p>
      <dialog ref={ref} aria-labelledby="reset-title">
        <h2 id="reset-title">처음으로 되돌릴까요?</h2>
        <p>지금까지 적은 거래 {count}개와 이유가 모두 지워집니다. 되돌릴 수 없습니다.</p>
        <form method="dialog">
          <button className="text-button" type="submit">
            계속 쓰기
          </button>
          <button className="button danger" type="button" onClick={() => void reset()}>
            모두 지우기
          </button>
        </form>
      </dialog>
    </section>
  )
}

function Erase() {
  const ref = useRef<HTMLDialogElement>(null)
  const navigate = useNavigate()
  const [message, setMessage] = useState('')
  const [isBusy, setIsBusy] = useState(false)

  const erase = async () => {
    setIsBusy(true)
    const problem = await eraseNotebook()
    setIsBusy(false)
    ref.current?.close()
    if (problem) setMessage(problem)
    else void navigate('/')
  }

  return (
    <section>
      <h2>공책 지우기</h2>
      <p>
        거래와 이름, 뉴스에 단 댓글과 하트, 라운지에 쓴 글까지 서버에 있는 것을 모두 지워요. 이
        코드로는 다시 열 수 없어요.
      </p>
      <div className="setting-actions">
        <button
          className="button danger"
          type="button"
          onClick={() => {
            ref.current?.showModal()
          }}
        >
          공책 지우기
        </button>
      </div>
      <p role="status">{message}</p>
      <dialog ref={ref} aria-labelledby="notebook-erase-title">
        <h2 id="notebook-erase-title">공책을 아주 지울까요?</h2>
        <p>남긴 것이 모두 사라지고, 되돌릴 수 없습니다.</p>
        <form method="dialog">
          <button className="text-button" type="submit">
            그만두기
          </button>
          <button
            className="button danger"
            type="button"
            disabled={isBusy}
            onClick={() => void erase()}
          >
            아주 지우기
          </button>
        </form>
      </dialog>
    </section>
  )
}

export default function Settings() {
  const { name, records } = useNotebook()
  const { code, isOwner, waiting } = useAccount()
  const navigate = useNavigate()

  return (
    <div className="settings">
      <h1>설정</h1>
      <NameForm key={`${code} ${name}`} name={name} />
      <MyCode key={code} text={code} />
      <SwitchForm hasNotebook={code !== '' || records.length > 0} />
      {isOwner && (
        <section>
          <h2>순위와 신고 확인</h2>
          <p>
            순위에 오른 거래를 그래프와 견주어 보고, 신고된 글을 지우거나 되돌려요.
            {waiting > 0 && <strong className="up"> 신고 {waiting}건이 기다려요.</strong>}
          </p>
          <div className="setting-actions">
            <Link className="button" to="/check">
              확인하러 가기
            </Link>
          </div>
        </section>
      )}
      <section>
        <h2>쓰는 법 다시 보기</h2>
        <p>종목을 고르는 것부터 거래를 적고 파는 것까지 차례대로 알려 줘요.</p>
        <div className="setting-actions">
          <button
            className="button"
            type="button"
            onClick={() => {
              startGuide(records.length)
              void navigate('/market')
            }}
          >
            따라 해 보기
          </button>
        </div>
      </section>
      <Reset count={records.length} />
      {!isOwner && (code !== '' || records.length > 0) && <Erase />}
    </div>
  )
}
