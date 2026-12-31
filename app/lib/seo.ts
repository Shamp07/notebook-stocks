import type { MetaDescriptor } from 'react-router'

import { defaultStocks, pathOf } from '../notebook/stocks.ts'

export const SITE = 'https://stocks.shamp.kr'
export const SITE_NAME = '공책 주식'
/** 메신저가 그림을 오래 기억하므로, 그림을 바꾸면 파일 이름도 바꾼다. */
export const SHARE_IMAGE = `${SITE}/share.jpg`

/** 검색에 나오는 쪽. 빌드할 때 HTML로 만들고 사이트맵에 넣는다. */
export const publicPaths: string[] = [
  '/',
  '/market',
  '/news',
  '/practice',
  '/terms',
  '/privacy',
  ...defaultStocks.map(({ symbol }) => pathOf(symbol)),
]

interface Page {
  title: string
  description: string
  path: string
  /** 링크를 보냈을 때의 짧은 제목과 설명. 없으면 검색에 쓰는 것과 같다. */
  share?: { title: string; description: string }
}

/** 검색에 나오는 쪽의 제목, 설명, 대표 주소와 공유 그림 */
export function pageMeta({ title, description, path, share }: Page): MetaDescriptor[] {
  const url = `${SITE}${path}`
  return [
    { title },
    { name: 'description', content: description },
    { name: 'robots', content: 'max-image-preview:large' },
    { tagName: 'link', rel: 'canonical', href: url },
    { property: 'og:type', content: 'website' },
    { property: 'og:site_name', content: SITE_NAME },
    { property: 'og:locale', content: 'ko_KR' },
    { property: 'og:url', content: url },
    { property: 'og:title', content: share?.title ?? title },
    { property: 'og:description', content: share?.description ?? description },
    { property: 'og:image', content: SHARE_IMAGE },
    { property: 'og:image:width', content: '1200' },
    { property: 'og:image:height', content: '630' },
    {
      property: 'og:image:alt',
      content: '"주식, 공책에 먼저 써 보세요"라고 쓴 노란 표지와, 사고판 때를 펜으로 표시한 그래프',
    },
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
