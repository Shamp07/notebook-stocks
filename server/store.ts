export interface Item {
  /** 바뀔 때마다 1씩 는다. 두 곳에서 동시에 적는 것을 막는다. */
  rev: number
  body: string
}

export interface Store {
  get: (key: string) => Promise<Item | null>
  /** `rev`가 지금 저장된 것의 바로 다음일 때만 적는다. 아니면 false. */
  put: (key: string, item: Item) => Promise<boolean>
}

/** 테스트와 개발 서버에서 쓰는 저장소. 끄면 사라진다. */
export function memoryStore(): Store {
  const items = new Map<string, Item>()
  return {
    get: (key) => Promise.resolve(items.get(key) ?? null),
    put: (key, item) => {
      if ((items.get(key)?.rev ?? 0) !== item.rev - 1) return Promise.resolve(false)
      items.set(key, item)
      return Promise.resolve(true)
    },
  }
}
