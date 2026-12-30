import { createStored } from '../lib/createStored'
import { createNotebook, type Notebook, parseNotebook } from './records'
import { codeOf, defaultStocks, type Stock } from './stocks'

const stored = createStored<Notebook>({
  key: 'notebook-stocks-records',
  parse: parseNotebook,
  create: createNotebook,
})

export const useNotebook = stored.useStored
export const updateNotebook = stored.update

export function stocksOf(notebook: Notebook): Stock[] {
  return [...notebook.added, ...defaultStocks]
}

export function nameOf(notebook: Notebook, symbol: string): string {
  return stocksOf(notebook).find((stock) => stock.symbol === symbol)?.name ?? codeOf(symbol)
}

/** 지금 시각을 기록에 쓰는 모양으로 */
export function nowText(): string {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}
