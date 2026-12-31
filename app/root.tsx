import '@fontsource/gaegu/700.css'
import '@fontsource/ibm-plex-sans-kr/400.css'
import '@fontsource/ibm-plex-sans-kr/600.css'
import './styles/app.css'

import { type ReactNode, useEffect } from 'react'
import { isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration } from 'react-router'

import type { Route } from './+types/root'
import { LostPage } from './components/LostPage'
import { SiteHeader } from './components/SiteHeader'

/**
 * 빌드할 때 만든 HTML에는 빈 공책이 들어 있다. 이미 쓰던 사람에게 남의 것 같은 빈 공책이
 * 잠깐 보이지 않도록, 앱이 제 공책을 읽을 때까지 가려 둔다. 연습장은 시세가 사람마다 다르다.
 */
const HIDE_BLANK = `try{
if(location.pathname.startsWith('/practice')||
/"code":"[^"]/.test(localStorage.getItem('notebook-stocks-account'))||
/"records":\\[\\{/.test(localStorage.getItem('notebook-stocks-records')))
document.documentElement.dataset.reading=''
}catch{}`

interface Props {
  children: ReactNode
}

export function Layout({ children }: Props) {
  useEffect(() => {
    delete document.documentElement.dataset.reading
  }, [])

  return (
    <html lang="ko" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#dedede" />
        {/* 네이버 서치어드바이저의 소유 확인. 지우면 확인이 풀린다. */}
        <meta name="naver-site-verification" content="4453ac38c58b0671259196db8045306cc9eae0bb" />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="icon" type="image/png" sizes="96x96" href="/favicon-96.png" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <script dangerouslySetInnerHTML={{ __html: HIDE_BLANK }} />
        <Meta />
        <Links />
        <script type="module" async src="https://shamp.kr/badge/shamp-badge.js" />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  )
}

export const meta: Route.MetaFunction = () => [{ title: '공책 주식' }]

export function HydrateFallback() {
  return null
}

export default function App() {
  return (
    <>
      <SiteHeader />
      <Outlet />
    </>
  )
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const isMissing = isRouteErrorResponse(error) && error.status === 404
  const detail = import.meta.env.DEV && error instanceof Error ? error.stack : undefined

  return (
    <>
      <SiteHeader />
      <LostPage isMissing={isMissing} detail={detail} />
    </>
  )
}
