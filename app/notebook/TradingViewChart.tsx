import { type ReactNode, useEffect, useRef, useState } from 'react'

import { percentFormula, wonFormula } from './profit'
import type { Holding } from './records'
import { codeOf } from './stocks'

const HOST = 'https://s3.tradingview.com/external-embedding'

/** full은 종목 쪽의 큰 그래프, mini는 목록의 작은 그래프, profit은 수익률 그래프, table은 종목마다의 수익률 표 */
type Size = 'full' | 'mini' | 'profit' | 'table'

const scripts: Record<Size, string> = {
  full: 'advanced-chart',
  mini: 'mini-symbol-overview',
  profit: 'advanced-chart',
  table: 'market-quotes',
}

/** 누를 수 있는 큰 그래프들이 함께 쓰는 설정 */
function commonSettings() {
  return {
    autosize: true,
    // 그래프의 시각과 쪽지에 적는 시각을 맞춘다.
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    locale: 'kr',
    theme: 'light',
    backgroundColor: '#fbfbfa',
    gridColor: 'rgba(120, 165, 156, 0.28)',
    hide_side_toolbar: true,
    allow_symbol_change: false,
    save_image: false,
    calendar: false,
    // 거래량(K, M)은 가격과 헷갈리기 쉽다. 정규장이 아닐 때의 가격('오버나잇', '프리')은 끄는 설정이 없다.
    hide_volume: true,
  }
}

function miniSettings(symbol: string) {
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

/**
 * TradingView가 주는 출처 표시. 색과 크기는 위젯 스크립트가 정한다.
 * 한 종목이면 `AAPL stock chart by TradingView`, 여럿을 합친 그래프면 `Track all markets on TradingView`
 */
function createCopyright(symbol: string | null): HTMLDivElement {
  const copyright = document.createElement('div')
  copyright.className = 'tradingview-widget-copyright'
  const link = document.createElement('a')
  link.href = `https://www.tradingview.com/${symbol ? `symbols/${symbol.replace(':', '-')}/` : ''}`
  link.rel = 'noopener nofollow'
  link.target = '_blank'
  const label = document.createElement('span')
  label.className = 'blue-text'
  label.textContent = symbol ? `${codeOf(symbol)} stock chart` : 'Track all markets on TradingView'
  link.append(label)
  copyright.append(link)
  if (symbol) {
    const trademark = document.createElement('span')
    trademark.className = 'trademark'
    trademark.textContent = ' by TradingView'
    copyright.append(trademark)
  }
  return copyright
}

interface WidgetProps {
  size: Size
  /** 위젯에 보낼 설정을 적은 JSON. 바꾸려면 key도 함께 바꾼다. */
  settings: string
  /** 출처에 적을 종목. 여러 종목을 합친 그래프면 null */
  source: string | null
  label: string
  /** 안에 든 줄 수로 정하는 높이 */
  height?: number
  children?: ReactNode
}

/**
 * TradingView가 제공하는 위젯. 화면만 빌려 오는 것이라 가격을 읽을 수는 없다.
 * 화면에 들어올 때 불러온다. 작은 그래프와 표는 누르거나 옆으로 넘기지 못하게 한다.
 * 출처 표시는 TradingView가 주는 코드 그대로 두어야 한다. 문구, 링크, 클래스를 바꾸지 않는다.
 */
function Widget({ size, settings, source, label, height, children }: WidgetProps) {
  const frameRef = useRef<HTMLDivElement>(null)
  const [isBroken, setIsBroken] = useState(false)

  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return

    const load = () => {
      const script = document.createElement('script')
      script.src = `${HOST}/embed-widget-${scripts[size]}.js`
      script.async = true
      script.textContent = settings
      script.addEventListener('error', () => {
        setIsBroken(true)
      })
      const widget = document.createElement('div')
      widget.className = 'tradingview-widget-container__widget'
      frame.replaceChildren(widget, createCopyright(source), script)
    }

    // 위젯이 iframe을 넣으면 키보드로도 들어가지 않게 한다. 출처 링크는 그대로 눌린다.
    const inserted = new MutationObserver(() => {
      const iframe = frame.querySelector('iframe')
      if (iframe) iframe.inert = true
    })
    if (size === 'mini' || size === 'table')
      inserted.observe(frame, { childList: true, subtree: true })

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
  }, [size, settings, source])

  return (
    <figure className={`tv-chart ${size}`} aria-label={label}>
      {/* 위젯이 자기 상자의 높이를 바꾸므로 바깥 상자로 크기를 정한다. */}
      <div className="tv-frame" hidden={isBroken} style={height ? { height } : undefined}>
        <div ref={frameRef} className="tradingview-widget-container" />
      </div>
      {isBroken && <p className="tv-broken">그래프를 불러오지 못했어요.</p>}
      {children && <figcaption>{children}</figcaption>}
    </figure>
  )
}

interface ChartProps {
  symbol: string
  name: string
  size: 'full' | 'mini'
  /** 막대 하나의 길이. 분이나 `D` */
  interval?: string
}

/** 한 종목의 가격 그래프 */
export function TradingViewChart({ symbol, name, size, interval = '15' }: ChartProps) {
  const settings =
    size === 'mini'
      ? miniSettings(symbol)
      : { ...commonSettings(), symbol, interval, style: '1', withdateranges: true }
  return (
    <Widget
      key={`${symbol} ${interval}`}
      size={size}
      settings={JSON.stringify(settings)}
      source={symbol}
      label={`${name} 그래프`}
    >
      {size === 'full' && '초록은 오름, 빨강은 내림입니다.'}
    </Widget>
  )
}

interface ProfitProps {
  /** 미국 주식만 */
  holdings: Holding[]
  /** 1달러에 몇 원인지 */
  rate: number
  label: string
  children: ReactNode
}

/** 표의 머리, 묶음 이름, 한 줄, 아래 로고 자리의 높이. 위젯이 정한 크기다. */
const HEAD = 52
const GROUP = 38
const ROW = 36
const FOOT = 84

/**
 * 종목마다 지금 얼마나 올랐는지 적힌 표. 가진 사람이 아무것도 적지 않아도 보인다.
 * 위젯은 종목 대신 계산식을, 이름 대신 우리가 정한 글을 받는다. 계산은 TradingView가 한다.
 */
export function ProfitTable({
  holdings,
  nameOf,
  rate,
  label,
  children,
}: ProfitProps & { nameOf: (symbol: string) => string }) {
  const rowsOf = (formula: typeof percentFormula) => [
    ...(holdings.length > 1 ? [{ name: formula(holdings, rate), displayName: '모두 합치면' }] : []),
    ...holdings.map((holding) => ({
      name: formula([holding], rate),
      displayName: nameOf(holding.symbol),
    })),
  ]
  const groups = [
    { name: '수익률 (%)', symbols: rowsOf(percentFormula) },
    { name: '번 돈 (만 원)', symbols: rowsOf(wonFormula) },
  ]
  const settings = JSON.stringify({
    width: '100%',
    height: '100%',
    locale: 'kr',
    colorTheme: 'light',
    isTransparent: true,
    showSymbolLogo: false,
    symbolsGroups: groups,
  })
  const rows = groups.reduce((sum, { symbols }) => sum + symbols.length, 0)
  return (
    <Widget
      key={settings}
      size="table"
      settings={settings}
      source={null}
      label={label}
      height={HEAD + GROUP * groups.length + ROW * rows + FOOT}
    >
      {children}
    </Widget>
  )
}

/** 산 가격을 0으로 놓은 수익률(%) 그래프. 여럿이면 하나로 합친다. 계산식은 하루 단위로만 그려진다. */
export function ProfitChart({ holdings, rate, label, children }: ProfitProps) {
  const [only, second] = holdings
  const settings = JSON.stringify({
    ...commonSettings(),
    symbol: percentFormula(holdings, rate),
    interval: 'D',
    style: '3',
    hide_top_toolbar: true,
    hide_legend: true,
  })
  return (
    <Widget
      key={settings}
      size="profit"
      settings={settings}
      source={only && !second ? only.symbol : null}
      label={label}
    >
      {children}
    </Widget>
  )
}
