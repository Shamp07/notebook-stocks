import { Link } from 'react-router'

import stockIcon from '../assets/icons/stock.svg'

export function SiteHeader() {
  return (
    <header className="site-header">
      <Link className="logo" to="/">
        <img src={stockIcon} alt="" width="36" height="36" />
        공책 주식
      </Link>
      <shamp-badge project="notebook-stocks" compact />
    </header>
  )
}
