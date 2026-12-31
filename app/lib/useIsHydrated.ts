import { useSyncExternalStore } from 'react'

const subscribe = () => () => undefined

/** 빌드할 때 만든 HTML에 이어 붙는 동안은 false. 주소의 `?` 뒤처럼 빌드할 때 모르는 것을 읽기 전에 쓴다. */
export function useIsHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )
}
