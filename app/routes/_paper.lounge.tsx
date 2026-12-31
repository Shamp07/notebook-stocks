import { type SyntheticEvent, useEffect, useState } from 'react'
import { Link } from 'react-router'

import { hiddenMeta } from '../lib/seo'
import { CommentLine } from '../notebook/CommentLine'
import type { Comment, CommentEdit } from '../notebook/comments'
import { gatherPosts, POST_MAX, withFront } from '../notebook/lounge'
import { callLounge, readLounge, useMyId, useNotebook } from '../notebook/store'
import type { Route } from './+types/_paper.lounge'

export const meta: Route.MetaFunction = () => hiddenMeta('라운지')

/** 열어 두면 새 글이 저절로 보이도록 다시 읽는 간격 */
const REFRESH_MS = 20_000

function PostForm({ onWrite }: { onWrite: (text: string) => Promise<string> }) {
  const { name } = useNotebook()
  const [text, setText] = useState('')
  const [problem, setProblem] = useState('')
  const [isBusy, setIsBusy] = useState(false)

  const write = async () => {
    setIsBusy(true)
    const failure = await onWrite(text)
    setProblem(failure)
    if (!failure) setText('')
    setIsBusy(false)
  }

  const handleSubmit = (event: SyntheticEvent) => {
    event.preventDefault()
    if (!isBusy && text.trim()) void write()
  }

  return (
    <form className="post-form" onSubmit={handleSubmit}>
      <textarea
        className="written"
        rows={3}
        aria-label="라운지에 남길 글"
        aria-describedby="post-help"
        placeholder="아무 말이나 편하게 남겨요"
        value={text}
        maxLength={POST_MAX}
        onChange={(event) => {
          setText(event.target.value)
          setProblem('')
        }}
      />
      <div>
        <p id="post-help">
          {name ? (
            <>
              <strong>{name}</strong> 이름으로 남겨요.
            </>
          ) : (
            <>
              이름 없이 번호만 보여요. <Link to="/settings">이름 쓰기</Link>
            </>
          )}
        </p>
        {text.length > POST_MAX - 50 && (
          <p>
            {text.length} / {POST_MAX}
          </p>
        )}
        <button className="button" type="submit" disabled={isBusy || !text.trim()}>
          남기기
        </button>
      </div>
      <p role="status">{problem}</p>
    </form>
  )
}

export default function Lounge() {
  const myId = useMyId()
  /** 서버에서 읽은 글과, 방금 내가 쓰거나 바꾼 글 */
  const [posts, setPosts] = useState<Comment[]>()
  const [mine, setMine] = useState<Comment[]>([])
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set())
  /** 이어서 읽을 쪽. 아직 모르면 undefined, 더 없으면 null */
  const [older, setOlder] = useState<number | null>()
  const [problem, setProblem] = useState('')
  const [isBusy, setIsBusy] = useState(false)

  useEffect(() => {
    let isGone = false
    const load = () => {
      if (document.visibilityState === 'hidden') return
      void readLounge().then((reply) => {
        if (isGone) return
        if ('problem' in reply) {
          setProblem('라운지를 불러오지 못했어요.')
          return
        }
        setProblem('')
        setPosts((list = []) => withFront(list, reply))
        setOlder((page) => (page === undefined ? reply.older : page))
      })
    }
    load()
    const timer = setInterval(load, REFRESH_MS)
    document.addEventListener('visibilitychange', load)
    return () => {
      isGone = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', load)
    }
  }, [])

  const readMore = async (page: number) => {
    setIsBusy(true)
    const reply = await readLounge(page)
    setIsBusy(false)
    if ('problem' in reply) {
      setProblem(reply.problem)
      return
    }
    setPosts((list = []) => [...reply.posts, ...list])
    setOlder(reply.older)
  }

  const keep = (next: Comment[]) => {
    const ids = new Set(next.map(({ id }) => id))
    setMine((list) => [...list.filter(({ id }) => !ids.has(id)), ...next])
  }

  const write = async (text: string): Promise<string> => {
    const reply = await callLounge({ type: 'post', text })
    if ('problem' in reply) return reply.problem
    keep(reply.posts)
    return ''
  }

  const edit = async (post: string, type: CommentEdit): Promise<string> => {
    const reply = await callLounge({ type, post })
    if ('problem' in reply) return reply.problem
    if (type === 'remove') setRemoved((ids) => new Set([...ids, post]))
    else keep(reply.posts)
    return ''
  }

  const shown = gatherPosts([posts ?? [], mine], removed)

  return (
    <>
      <h1>라운지</h1>
      <p className="footnote">
        누구나 들러 한마디씩 남기는 곳이에요. 욕설, 광고, 종목 추천, 개인정보는 남기지 말아 주세요.{' '}
        <Link to="/terms">이용 안내</Link>
      </p>
      <PostForm onWrite={write} />
      <p role="status">{problem || (posts ? '' : '불러오고 있어요.')}</p>
      {posts && shown.length === 0 && (
        <p className="written pen">아직 아무도 없다. 첫 줄을 남겨 보자.</p>
      )}
      {/* 사람들이 쓴 이름과 글이 검색 결과의 설명에 나오지 않게 한다. */}
      <ol className="posts" data-nosnippet>
        {shown.map((post) => (
          <li key={post.id} className={post.by === myId ? 'mine' : ''}>
            <CommentLine comment={post} onEdit={(type) => edit(post.id, type)} />
          </li>
        ))}
      </ol>
      {typeof older === 'number' && (
        <button
          className="text-button"
          type="button"
          disabled={isBusy}
          onClick={() => void readMore(older)}
        >
          이전 글 더 보기
        </button>
      )}
    </>
  )
}
