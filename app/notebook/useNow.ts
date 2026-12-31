import { useEffect, useState } from 'react'

import { nowText } from './store'

/** 화면을 켜 둔 채 시간이 지나도 따라 바뀌는, 서버 시계로 본 지금 시각 */
export function useNow(): string {
  const [now, setNow] = useState(nowText)
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(nowText())
    }, 10_000)
    return () => {
      clearInterval(timer)
    }
  }, [])
  return now
}
