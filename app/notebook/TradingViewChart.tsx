import { useEffect, useRef, useState } from 'react'

import { codeOf } from './stocks'

const HOST = 'https://s3.tradingview.com/external-embedding'

interface Props {
  symbol: string
  name: string
  /** full은 종목 쪽의 큰 그래프, mini는 목록의 작은 그래프 */
  size: 'full' | 'mini'
}

function settingsOf(symbol: string, size: Props['size']) {
  if (size === 'mini') {
    return {
      symbol,
      width: '100%',
      height: '100%',
      autosize: true,
      locale: 'kr',
      dateRange: '3M',
      colorTheme: 'light',
      isTransparent: true,
      noTimeScale: true,
      trendLineColor: '#24262b',
      underLineColor: 'rgba(36, 38, 43, 0.08)',
      underLineBottomColor: 'rgba(36, 38, 43, 0)',
    }
  }
  return {
    symbol,
    autosize: true,
    interval: '15',
    // 그래프의 시각과 쪽지에 적는 시각을 맞춘다.
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    locale: 'kr',
    theme: 'light',
    style: '1',
    backgroundColor: '#fbfbfa',
    gridColor: 'rgba(120, 165, 156, 0.28)',
    withdateranges: true,
    hide_side_toolbar: true,
    allow_symbol_change: false,
    save_image: false,
    calendar: false,
  }
}

/** `AAPL stock chart by TradingView`. 색과 크기는 위젯 스크립트가 정한다. */
function createCopyright(symbol: string): HTMLDivElement {
  const copyright = document.createElement('div')
  copyright.className = 'tradingview-widget-copyright'
  const link = document.createElement('a')
  link.href = `https://www.tradingview.com/symbols/${symbol.replace(':', '-')}/`
  link.rel = 'noopener nofollow'
  link.target = '_blank'
  const label = document.createElement('span')
  label.className = 'blue-text'
  label.textContent = `${codeOf(symbol)} stock chart`
  const trademark = document.createElement('span')
  trademark.className = 'trademark'
  trademark.textContent = ' by TradingView'
  link.append(label)
  copyright.append(link, trademark)
  return copyright
}

/**
 * TradingView가 제공하는 위젯. 화면만 빌려 오는 것이라 가격을 읽을 수는 없다.
 * 화면에 들어올 때 불러온다. 작은 그래프는 누르지 못하게 하고, 감싼 카드가 대신 눌린다.
 * 출처 표시는 TradingView가 주는 코드 그대로 두어야 한다. 문구, 링크, 클래스를 바꾸지 않는다.
 */
export function TradingViewChart({ symbol, name, size }: Props) {
  const frameRef = useRef<HTMLDivElement>(null)
  const [isBroken, setIsBroken] = useState(false)

  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return

    const load = () => {
      const script = document.createElement('script')
      script.src = `${HOST}/embed-widget-${size === 'full' ? 'advanced-chart' : 'mini-symbol-overview'}.js`
      script.async = true
      script.textContent = JSON.stringify(settingsOf(symbol, size))
      script.addEventListener('error', () => {
        setIsBroken(true)
      })
      const widget = document.createElement('div')
      widget.className = 'tradingview-widget-container__widget'
      frame.replaceChildren(widget, createCopyright(symbol), script)
    }

    // 위젯이 iframe을 넣으면 작은 그래프는 키보드로도 들어가지 않게 한다. 출처 링크는 그대로 눌린다.
    const inserted = new MutationObserver(() => {
      const iframe = frame.querySelector('iframe')
      if (iframe) iframe.inert = true
    })
    if (size === 'mini') inserted.observe(frame, { childList: true, subtree: true })

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        observer.disconnect()
        load()
      },
      { rootMargin: '200px' },
    )
    observer.observe(frame)
    return () => {
      observer.disconnect()
      inserted.disconnect()
      frame.replaceChildren()
    }
  }, [symbol, size])

  return (
    <figure className={`tv-chart ${size}`} aria-label={`${name} 그래프`}>
      {/* 위젯이 자기 상자의 높이를 바꾸므로 바깥 상자로 크기를 정한다. */}
      <div className="tv-frame" hidden={isBroken}>
        <div ref={frameRef} className="tradingview-widget-container" />
      </div>
      {isBroken && <p className="tv-broken">그래프를 불러오지 못했어요.</p>}
      {size === 'full' && <figcaption>초록은 오름, 빨강은 내림입니다.</figcaption>}
    </figure>
  )
}
