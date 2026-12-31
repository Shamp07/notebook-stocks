import { useSyncExternalStore } from 'react'

interface Options<T> {
  key: string
  /** 저장된 글을 읽는다. 없거나 읽을 수 없으면 null. */
  parse: (text: string | null) => T | null
  create: () => T
  /** 빌드할 때 만드는 HTML에 넣을 값. 언제나 같아야 한다. */
  initial: T
}

/** localStorage에 저장하고 탭끼리 맞추는 상태 */
export function createStored<T>({ key, parse, create, initial }: Options<T>) {
  let current: T | null = null
  const listeners = new Set<() => void>()

  const save = (value: T): void => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      // 저장소를 쓸 수 없으면 이 탭에서만 기록한다.
    }
  }

  const notify = (): void => {
    listeners.forEach((listener) => {
      listener()
    })
  }

  const read = (): T => {
    if (current !== null) return current
    let saved: string | null = null
    try {
      saved = localStorage.getItem(key)
    } catch {
      // 위와 같다.
    }
    const parsed = parse(saved)
    current = parsed ?? create()
    if (parsed === null) save(current)
    return current
  }

  const update = (change: (value: T) => T): void => {
    current = change(read())
    save(current)
    notify()
  }

  const onStorage = (event: StorageEvent): void => {
    if (event.key !== key) return
    current = parse(event.newValue)
    notify()
  }

  const subscribe = (listener: () => void): (() => void) => {
    if (listeners.size === 0) window.addEventListener('storage', onStorage)
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
      if (listeners.size === 0) window.removeEventListener('storage', onStorage)
    }
  }

  return { useStored: () => useSyncExternalStore(subscribe, read, () => initial), read, update }
}
