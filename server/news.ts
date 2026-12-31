import { koreanTime } from '../app/lib/clock.ts'
import { tidyText } from '../app/notebook/comments.ts'
import {
  type Article,
  COMMENT_MAX,
  NEWS_SHOWN,
  readStories,
  replaceStories,
  storiesOf,
  type Story,
} from '../app/notebook/news.ts'
import { isObject } from '../app/notebook/records.ts'
import {
  type Book,
  BOOK_MAX,
  codeOf,
  type Context,
  CROWDED,
  fail,
  NO_CODE,
  open,
  pick,
  readJson,
  reply,
  replyToAll,
  update,
  WRONG,
} from './book.ts'
import { MINUTE } from './limit.ts'
import type { Reports } from './reports.ts'
import {
  type Actor,
  actorOf,
  editComments,
  isEdit,
  MUTED,
  readStored,
  shownOf,
  type StoredComment,
  TOO_FAST,
  withoutPerson,
} from './talk.ts'

/** 뉴스 하나에 달린 하트와 댓글 */
interface Talk {
  /** 하트를 단 공책의 번호 */
  hearts: string[]
  comments: StoredComment[]
}

const NEWS = 'news'
const COMMENTS_MAX = 200
/** 한 사람이 뉴스 하나에 달 수 있는 댓글 수 */
const MINE_MAX = 10

const talkKey = (news: string): string => `talk#${news}`
const storiesIn = (body: string | null): Story[] => readStories(JSON.parse(body ?? '[]'))

function readTalk(body: string | null): Talk {
  const value: unknown = JSON.parse(body ?? 'null')
  if (!isObject(value)) return { hearts: [], comments: [] }
  return {
    hearts: Array.isArray(value.hearts) ? value.hearts.filter((id) => typeof id === 'string') : [],
    comments: readStored(value.comments),
  }
}

/** 하트를 단 번호는 보내지 않고 수만 보낸다. */
const toArticle = (story: Story, talk: Talk, reader: string | undefined): Article => ({
  ...story,
  hearts: talk.hearts.length,
  isHearted: reader !== undefined && talk.hearts.includes(reader),
  comments: talk.comments.map(shownOf),
})

export function createNews({ store, now, ownerId, isBusy }: Context, reports: Reports) {
  const readNews = async () => storiesIn((await store.get(NEWS))?.body ?? null)
  const talkOf = async (story: string) => readTalk((await store.get(talkKey(story)))?.body ?? null)

  /** 뉴스가 아주 내려가면 거기 달린 이름과 글도 남기지 않는다. */
  const forget = (story: string) =>
    update(store, talkKey(story), (body) => [
      body === null || body === 'null' ? null : 'null',
      null,
    ])

  /** 바뀐 공책을 뉴스에 옮긴다. 지운 공책이면 null */
  async function publish(id: string, book: Book | null): Promise<void> {
    const own =
      book && !book.isImported
        ? storiesOf(id, { ...book.notebook, ...(book.isMuted && { name: '' }) }, book.excluded)
        : []
    const done = await update<Story[]>(store, NEWS, (body) => {
      const stories = storiesIn(body)
      const next = replaceStories(stories, id, own)
      if (JSON.stringify(next) === JSON.stringify(stories)) return [null, []]
      const staying = new Set(next.map((story) => story.id))
      return [JSON.stringify(next), stories.filter((story) => !staying.has(story.id))]
    })
    if (!done) throw new Error('뉴스를 고치지 못했습니다. 동시에 바뀐 공책이 많습니다.')
    await Promise.all(done.result.map((story) => forget(story.id)))
  }

  async function list(reader: string | undefined): Promise<Response> {
    const stories = (await readNews()).filter(({ isHeld }) => !isHeld).slice(0, NEWS_SHOWN)
    const articles = await Promise.all(
      stories.map(async (story) => toArticle(story, await talkOf(story.id), reader)),
    )
    // 하트를 달았는지는 사람마다 다르다. 공책이 없는 사람에게는 모두 같은 답을 준다.
    return reader === undefined ? replyToAll(articles, 10) : reply(articles)
  }

  /** 하트나 댓글을 바꾼다. 할 수 없으면 까닭을 준다. */
  function change(
    { hearts, comments }: Talk,
    action: Record<string, unknown>,
    actor: Actor,
  ): { talk: Talk; isReported: boolean } | string {
    if (action.type === 'heart' && typeof action.isOn === 'boolean') {
      const others = hearts.filter((id) => id !== actor.id)
      const next = action.isOn ? [...others, actor.id] : others
      return { talk: { hearts: next, comments }, isReported: false }
    }
    if (action.type === 'comment' && typeof action.text === 'string') {
      const text = tidyText(action.text, COMMENT_MAX)
      if (!text) return '댓글을 적어 주세요.'
      if (actor.isMuted) return MUTED
      if (comments.length >= COMMENTS_MAX) return '댓글이 가득 찼어요.'
      if (comments.filter(({ by }) => by === actor.id).length >= MINE_MAX) {
        return `한 뉴스에는 댓글을 ${String(MINE_MAX)}개까지 달 수 있어요.`
      }
      const { id: by, name } = actor
      const comment = { id: pick(8), by, name, at: koreanTime(now()), text }
      return { talk: { hearts, comments: [...comments, comment] }, isReported: false }
    }
    if (isEdit(action.type)) {
      const edited = editComments(comments, action.comment, action.type, actor)
      if (typeof edited === 'string') return edited
      return { talk: { hearts, comments: edited.comments }, isReported: edited.isReported }
    }
    return WRONG
  }

  async function news(request: Request): Promise<Response> {
    const isRead = request.method !== 'PATCH'
    if (isRead && !codeOf(request)) return list(undefined)
    const opened = await open(store, request)
    if (isRead) return list(opened?.id)

    if (!opened) return fail(401, NO_CODE)
    if (isBusy(`talk ${opened.id}`, 20, MINUTE)) return fail(429, TOO_FAST)
    const action = await readJson(request)
    if (!isObject(action)) return fail(400, WRONG)
    const story = (await readNews()).find(({ id, isHeld }) => id === action.news && !isHeld)
    if (!story) return fail(409, '내려간 뉴스예요. 새로고침해 주세요.')

    const actor = actorOf(opened.id, opened.book, ownerId)
    const done = await update<ReturnType<typeof change>>(store, talkKey(story.id), (body) => {
      const changed = change(readTalk(body), action, actor)
      if (typeof changed === 'string') return [null, changed]
      const next = JSON.stringify(changed.talk)
      if (Buffer.byteLength(next) > BOOK_MAX) return [null, '이 뉴스에는 더 달 수 없어요.']
      return [next === body ? null : next, changed]
    })
    if (!done) return fail(503, CROWDED)
    const { result } = done
    if (typeof result === 'string') return fail(409, result)
    if (result.isReported) {
      await reports.add({ place: 'news', news: story.id, comment: String(action.comment) })
    }
    return reply([toArticle(story, result.talk, actor.id)])
  }

  return {
    news,
    publish,
    /** 신고된 댓글을 찾는다. 가린 글도 그대로 준다. */
    commentsOf: async (story: string) => (await talkOf(story)).comments,
    /** 공책을 지울 때 그 사람의 하트, 댓글, 신고를 모두 뺀다. */
    async erase(id: string): Promise<void> {
      const stories = await readNews()
      await Promise.all(
        stories.map((story) =>
          update(store, talkKey(story.id), (body) => {
            const { hearts, comments } = readTalk(body)
            const rest = withoutPerson(comments, id)
            if (!rest && !hearts.includes(id)) return [null, null]
            const others = hearts.filter((one) => one !== id)
            return [JSON.stringify({ hearts: others, comments: rest ?? comments }), null]
          }),
        ),
      )
    },
  }
}

export type News = ReturnType<typeof createNews>
