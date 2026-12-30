import { useSyncExternalStore } from 'react'

import { createNotebook, type Notebook, parseNotebook } from './engine'

const STORAGE_KEY = 'notebook-stocks'

let current: Notebook | null = null
const listeners = new Set<() => void>()

function newNotebook(): Notebook {
  return createNotebook(Math.floor(Math.random() * 2 ** 31))
}

function read(): Notebook {
  if (current) return current
  let saved: string | null = null
  try {
    saved = localStorage.getItem(STORAGE_KEY)
  } catch {
    // 저장소를 쓸 수 없으면 이 탭에서만 기록한다.
  }
  current = parseNotebook(saved)
  if (!current) {
    // 새로고침해도 같은 시세가 이어지도록 새 공책을 바로 저장한다.
    current = newNotebook()
    save(current)
  }
  return current
}

function save(notebook: Notebook): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notebook))
  } catch {
    // 위와 같다.
  }
}

function write(next: Notebook): void {
  current = next
  save(next)
  listeners.forEach((listener) => {
    listener()
  })
}

function onStorage(event: StorageEvent): void {
  if (event.key !== STORAGE_KEY) return
  current = parseNotebook(event.newValue)
  listeners.forEach((listener) => {
    listener()
  })
}

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) window.addEventListener('storage', onStorage)
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) window.removeEventListener('storage', onStorage)
  }
}

export function useNotebook(): Notebook {
  return useSyncExternalStore(subscribe, read)
}

export function updateNotebook(update: (notebook: Notebook) => Notebook): void {
  write(update(read()))
}

export function resetNotebook(): void {
  write({ ...newNotebook(), name: read().name })
}
