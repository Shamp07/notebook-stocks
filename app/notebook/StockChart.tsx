import { codeOf, marketOf } from './stocks'
import { TradingViewChart } from './TradingViewChart'

interface Props {
  symbol: string
  name: string
}

/**
 * 종목 쪽의 그래프.
 * TradingView 위젯은 한국거래소 종목을 보여 주지 않아, 국내 종목은 바깥 그래프를 새 창으로 연다.
 */
export function StockChart({ symbol, name }: Props) {
  if (marketOf(symbol) === 'us') return <TradingViewChart symbol={symbol} name={name} size="full" />

  return (
    <div className="outside-chart">
      <h2>{name} 그래프는 새 창에서 볼 수 있어요</h2>
      <p>그래프를 옆에 띄워 놓고, 본 가격을 쪽지에 적어 주세요.</p>
      <a
        className="button"
        href={`https://finance.naver.com/item/fchart.naver?code=${codeOf(symbol)}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        네이버 증권에서 그래프 열기
      </a>
      <a
        href={`https://kr.tradingview.com/symbols/${symbol.replace(':', '-')}/`}
        target="_blank"
        rel="noopener noreferrer"
      >
        TradingView에서 열기
      </a>
    </div>
  )
}
