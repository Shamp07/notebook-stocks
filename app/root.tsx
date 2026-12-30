import '@fontsource/gaegu/700.css'
import '@fontsource/ibm-plex-sans-kr/400.css'
import '@fontsource/ibm-plex-sans-kr/600.css'
import './styles/app.css'

import type { ReactNode } from 'react'
import { isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration } from 'react-router'

import type { Route } from './+types/root'
import { LostPage } from './components/LostPage'
import { SiteHeader } from './components/SiteHeader'

const description = '진짜 그래프를 보고, 가상의 돈으로 사고판 가격과 이유를 직접 적는 모의투자 공책'

interface Props {
  children: ReactNode
}

export function Layout({ children }: Props) {
  return (
    <html lang="ko">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="description" content={description} />
        <meta name="theme-color" content="#dedede" />
        <meta property="og:title" content="공책 주식" />
        <meta property="og:description" content={description} />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <Meta />
        <Links />
        <script type="module" src="/badge/shamp-badge.js" />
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
