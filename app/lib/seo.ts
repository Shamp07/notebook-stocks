import type { MetaDescriptor } from 'react-router'

import { defaultStocks, pathOf } from '../notebook/stocks.ts'

export const SITE = 'https://stocks.shamp.kr'
export const SITE_NAME = '공책 주식'

/** 검색에 나오는 쪽. 빌드할 때 HTML로 만들고 사이트맵에 넣는다. */
export const publicPaths: string[] = [
  '/',
  '/market',
  '/news',
  '/practice',
  ...defaultStocks.map(({ symbol }) => pathOf(symbol)),
]

interface Page {
  title: string
  description: string
  path: string
}

/** 검색에 나오는 쪽의 제목, 설명, 대표 주소와 공유 그림 */
export function pageMeta({ title, description, path }: Page): MetaDescriptor[] {
  const url = `${SITE}${path}`
  const image = `${SITE}/og.jpg`
  return [
    { title },
    { name: 'description', content: description },
    { name: 'robots', content: 'max-image-preview:large' },
    { tagName: 'link', rel: 'canonical', href: url },
    { property: 'og:type', content: 'website' },
    { property: 'og:site_name', content: SITE_NAME },
    { property: 'og:locale', content: 'ko_KR' },
    { property: 'og:url', content: url },
    { property: 'og:title', content: title },
    { property: 'og:description', content: description },
    { property: 'og:image', content: image },
    { property: 'og:image:width', content: '1200' },
    { property: 'og:image:height', content: '630' },
    { property: 'og:image:alt', content: '노란 공책 표지와 "주식, 공책에 먼저 써 보세요"' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ]
}

/** 사람마다 내용이 다르거나 비어 있어 검색에 나올 필요가 없는 쪽 */
export function hiddenMeta(title?: string): MetaDescriptor[] {
  return [
    ...(title === undefined ? [] : [{ title: `${title} - ${SITE_NAME}` }]),
    { name: 'robots', content: 'noindex' },
  ]
}
