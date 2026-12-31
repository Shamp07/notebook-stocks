import { createStored } from '../lib/createStored'
import { createNotebook, type Notebook, parseNotebook } from './engine'

function newNotebook(): Notebook {
  return createNotebook(Math.floor(Math.random() * 2 ** 31))
}

const stored = createStored<Notebook>({
  key: 'notebook-stocks',
  parse: parseNotebook,
  create: newNotebook,
  initial: createNotebook(1),
})

export const useNotebook = stored.useStored
export const updateNotebook = stored.update

export function resetNotebook(): void {
  updateNotebook(({ name }) => ({ ...newNotebook(), name }))
}
