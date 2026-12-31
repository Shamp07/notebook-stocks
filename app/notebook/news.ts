/** 한 번 팔아 크게 번 거래로 만드는 뉴스. 하트와 댓글을 달 수 있다. */
import { isObject, type Notebook, readLedger } from './records.ts'
import { codeOf, defaultStocks, isSymbol } from './stocks.ts'

/** 한 번 팔아 이만큼 벌면 뉴스가 된다. 원 */
export const NEWS_PROFIT = 300_000
/** 화면에 보이는 뉴스 수 */
export const NEWS_SHOWN = 20
/** 빠지는 뉴스가 생겨도 채울 수 있도록 넉넉히 남긴다. */
const NEWS_KEPT = 60
export const COMMENT_MAX = 200

export interface Story {
  /** 공책을 되돌려 기록의 id가 다시 1부터 시작해도 겹치지 않도록 시각까지 넣는다. */
  id: string
  /** 판 사람의 공책 번호 */
  owner: string
  name: string
  symbol: string
  stock: string
  /** 판 시각 */
  at: string
  /** 산 돈과 번 돈. 원 */
  cost: number
  profit: number
}

export interface Comment {
  id: string
  /** 쓴 사람의 공책 번호 */
  by: string
  name: string
  at: string
  text: string
}

/** 화면에 보내는 뉴스 */
export interface Article extends Story {
  hearts: number
  isHearted: boolean
  comments: (Comment & { canRemove: boolean })[]
}

export type NewsAction =
  | { type: 'heart'; news: string; isOn: boolean }
  | { type: 'comment'; news: string; text: string }
  | { type: 'remove'; news: string; comment: string }

/** 한 공책에서 뉴스가 될 거래. 운영자가 뺀 거래가 끼면 싣지 않는다. */
export function storiesOf(owner: string, notebook: Notebook, excluded: number[]): Story[] {
  const { closings } = readLedger(notebook)
  const stocks = [...notebook.added, ...defaultStocks]
  return notebook.records.flatMap(({ id, side, symbol, at }) => {
    if (side !== 'sell') return []
    const own = closings.filter(({ sell }) => sell.id === id)
    if (own.some(({ buy, sell }) => excluded.includes(buy.id) || excluded.includes(sell.id))) {
      return []
    }
    const profit = own.reduce((sum, closing) => sum + closing.profit, 0)
    if (profit < NEWS_PROFIT) return []
    return [
      {
        id: `${owner}-${String(id)}-${at.replace(/\D/g, '')}`,
        owner,
        name: notebook.name,
        symbol,
        stock: stocks.find((stock) => stock.symbol === symbol)?.name ?? codeOf(symbol),
        at,
        cost: own.reduce((sum, closing) => sum + closing.cost, 0),
        profit,
      },
    ]
  })
}

/** 그 공책의 뉴스를 새것으로 바꾼다. 고치거나 지운 거래의 뉴스도 함께 바뀐다. */
export function replaceStories(stories: Story[], owner: string, own: Story[]): Story[] {
  return [...stories.filter((story) => story.owner !== owner), ...own]
    .toSorted((a, b) => (a.at === b.at ? (a.id < b.id ? -1 : 1) : a.at < b.at ? 1 : -1))
    .slice(0, NEWS_KEPT)
}

export function tidyComment(text: string): string {
  return text
    .trim()
    .replace(/\n{3,}/g, '\n\n')
    .slice(0, COMMENT_MAX)
}

function isStory(value: unknown): value is Story & Record<string, unknown> {
  return (
    isObject(value) &&
    typeof value.id === 'string' &&
    typeof value.owner === 'string' &&
    typeof value.name === 'string' &&
    typeof value.symbol === 'string' &&
    isSymbol(value.symbol) &&
    typeof value.stock === 'string' &&
    typeof value.at === 'string' &&
    typeof value.cost === 'number' &&
    typeof value.profit === 'number'
  )
}

export function readStories(value: unknown): Story[] {
  return Array.isArray(value) ? value.filter(isStory) : []
}

function isComment(value: unknown): value is Comment & Record<string, unknown> {
  return (
    isObject(value) &&
    typeof value.id === 'string' &&
    typeof value.by === 'string' &&
    typeof value.name === 'string' &&
    typeof value.at === 'string' &&
    typeof value.text === 'string'
  )
}

export function readComments(value: unknown): Comment[] {
  return Array.isArray(value) ? value.filter(isComment) : []
}

/** 서버가 보낸 것에서 모양이 맞는 것만 읽는다. */
export function readArticles(value: unknown): Article[] {
  if (!Array.isArray(value)) return []
  return value.filter(isStory).map((story) => ({
    ...story,
    hearts: typeof story.hearts === 'number' ? story.hearts : 0,
    isHearted: story.isHearted === true,
    comments: Array.isArray(story.comments)
      ? story.comments
          .filter(isComment)
          .map((comment) => ({ ...comment, canRemove: comment.canRemove === true }))
      : [],
  }))
}
