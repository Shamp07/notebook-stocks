import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import type { Config } from '@react-router/dev/config'

import { publicPaths, SITE } from './app/lib/seo.ts'

export default {
  ssr: false,
  // 검색 로봇과 링크 미리보기가 자바스크립트 없이도 읽도록 HTML로 만들어 둔다.
  prerender: publicPaths,
  buildEnd: async ({ reactRouterConfig }) => {
    const client = join(reactRouterConfig.buildDirectory, 'client')
    const urls = publicPaths.map((path) => `  <url><loc>${SITE}${path}</loc></url>`)
    await writeFile(
      join(client, 'sitemap.xml'),
      [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...urls,
        '</urlset>',
        '',
      ].join('\n'),
    )
    // Vercel은 없는 주소에 404.html을 404로 답한다. 화면은 앱이 그린다.
    const fallback = await readFile(join(client, '__spa-fallback.html'), 'utf8')
    if (fallback.includes('<h1')) throw new Error('빈 HTML 자리에 다른 쪽이 들어갔습니다.')
    await writeFile(join(client, '404.html'), fallback)
  },
} satisfies Config
