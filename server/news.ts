import { koreanTime } from '../app/lib/clock.ts'
import {
  type Article,
  type Comment,
  NEWS_SHOWN,
  readComments,
  readStories,
  replaceStories,
  storiesOf,
  type Story,
  tidyComment,
} from '../app/notebook/news.ts'
import { isObject } from '../app/notebook/records.ts'
import { type Book, BOOK_MAX, fail, open, pick, readJson, RETRIES } from './book.ts'
import type { Store } from './store.ts'

interface Services {
  store: Store
  now: () => number
  ownerId?: string | undefined
}

/** 뉴스 하나에 달린 하트와 댓글 */
interface Talk {
  /** 하트를 단 공책의 번호 */
  hearts: string[]
  comments: Comment[]
}

const NEWS = 'news'
const COMMENTS_MAX = 200
/** 한 사람이 뉴스 하나에 달 수 있는 댓글 수 */
const MINE_MAX = 10

const talkKey = (news: string): string => `talk#${news}`

function readTalk(body = '{}'): Talk {
  const value: unknown = JSON.parse(body)
  if (!isObject(value)) return { hearts: [], comments: [] }
  return {
    hearts: Array.isArray(value.hearts) ? value.hearts.filter((id) => typeof id === 'string') : [],
    comments: readComments(value.comments),
  }
}

export function createNews({ store, now, ownerId }: Services) {
  const readNews = async () => {
    const item = await store.get(NEWS)
    return { rev: item?.rev ?? 0, stories: readStories(JSON.parse(item?.body ?? '[]')) }
  }

  /** 하트를 단 번호는 보내지 않고 수만 보낸다. */
  const toArticle = (story: Story, talk: Talk, reader: string | undefined): Article => ({
    ...story,
    hearts: talk.hearts.length,
    isHearted: reader !== undefined && talk.hearts.includes(reader),
    comments: talk.comments.map((comment) => ({
      ...comment,
      canRemove: reader !== undefined && (comment.by === reader || reader === ownerId),
    })),
  })

  async function updateNews(id: string, { notebook, isImported, excluded }: Book): Promise<void> {
    const own = isImported ? [] : storiesOf(id, notebook, excluded)
    try {
      for (let attempt = 0; attempt < RETRIES; attempt += 1) {
        const { rev, stories } = await readNews()
        const body = JSON.stringify(replaceStories(stories, id, own))
        if (body === JSON.stringify(stories)) return
        if (await store.put(NEWS, { rev: rev + 1, body })) return
      }
      console.error('뉴스를 고치지 못했습니다. 동시에 바뀐 공책이 많습니다.')
    } catch (error) {
      // 거래는 이미 적혔다. 뉴스는 다음에 적을 때 다시 맞춘다.
      console.error('뉴스를 고치지 못했습니다.', error)
    }
  }

  async function list(reader: string | undefined): Promise<Response> {
    const { stories } = await readNews()
    const articles = await Promise.all(
      stories.slice(0, NEWS_SHOWN).map(async (story) => {
        const item = await store.get(talkKey(story.id))
        return toArticle(story, readTalk(item?.body), reader)
      }),
    )
    return Response.json(articles, { headers: { 'Cache-Control': 'no-store' } })
  }

  /** 하트나 댓글을 바꾼다. 할 수 없으면 까닭을 준다. */
  function change(
    talk: Talk,
    action: Record<string, unknown>,
    reader: { id: string; name: string },
  ): Talk | string {
    const { hearts, comments } = talk
    if (action.type === 'heart' && typeof action.isOn === 'boolean') {
      const others = hearts.filter((id) => id !== reader.id)
      return { hearts: action.isOn ? [...others, reader.id] : others, comments }
    }
    if (action.type === 'comment' && typeof action.text === 'string') {
      const text = tidyComment(action.text)
      if (!text) return '댓글을 적어 주세요.'
      if (comments.length >= COMMENTS_MAX) return '댓글이 가득 찼어요.'
      if (comments.filter(({ by }) => by === reader.id).length >= MINE_MAX) {
        return `한 뉴스에는 댓글을 ${String(MINE_MAX)}개까지 달 수 있어요.`
      }
      const { id: by, name } = reader
      return {
        hearts,
        comments: [...comments, { id: pick(8), by, name, at: koreanTime(now()), text }],
      }
    }
    if (action.type === 'remove') {
      const target = comments.find(({ id }) => id === action.comment)
      if (!target) return '이미 지워진 댓글이에요.'
      if (target.by !== reader.id && reader.id !== ownerId) return '내가 쓴 댓글만 지울 수 있어요.'
      return { hearts, comments: comments.filter((comment) => comment !== target) }
    }
    return '보낸 내용이 올바르지 않아요.'
  }

  async function news(request: Request): Promise<Response> {
    const action = request.method === 'PATCH' ? await readJson(request.clone()) : undefined
    const opened = await open(store, request)
    if (action === undefined) return list(opened?.id)

    if (!opened) return fail(401, '코드가 맞지 않아요.')
    if (!isObject(action)) return fail(400, '보낸 내용이 올바르지 않아요.')
    const { stories } = await readNews()
    const story = stories.find(({ id }) => id === action.news)
    if (!story) return fail(409, '내려간 뉴스예요. 새로고침해 주세요.')

    const reader = { id: opened.id, name: opened.book.notebook.name }
    for (let attempt = 0; attempt < RETRIES; attempt += 1) {
      const item = await store.get(talkKey(story.id))
      const next = change(readTalk(item?.body), action, reader)
      if (typeof next === 'string') return fail(409, next)
      const body = JSON.stringify(next)
      if (Buffer.byteLength(body) > BOOK_MAX) return fail(409, '이 뉴스에는 더 달 수 없어요.')
      if (await store.put(talkKey(story.id), { rev: (item?.rev ?? 0) + 1, body })) {
        return Response.json([toArticle(story, next, reader.id)], {
          headers: { 'Cache-Control': 'no-store' },
        })
      }
    }
    return fail(503, '여러 사람이 함께 달고 있어요. 다시 해 주세요.')
  }

  return { news, updateNews }
}
