import { existsSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import { text } from 'node:stream/consumers'

import type { Connect, Plugin } from 'vite'

import { createApi, guard } from './api.ts'
import { dynamoStore } from './dynamo.ts'
import { fetchRate } from './rate.ts'
import { memoryStore } from './store.ts'

async function toRequest(request: IncomingMessage): Promise<Request> {
  const body = await text(request)
  const { method = 'GET', headers, url = '/' } = request
  return new Request(new URL(url, 'http://localhost'), {
    method,
    headers: { Authorization: headers.authorization ?? '' },
    ...(method !== 'GET' && { body }),
  })
}

function serve(middlewares: Connect.Server): void {
  const store = process.env.DYNAMODB_TABLE_NAME ? dynamoStore() : memoryStore()
  const api = createApi({ store, fetchRate, now: Date.now, ownerId: process.env.OWNER_NOTEBOOK })

  const answer = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    const incoming = await toRequest(request)
    const { pathname } = new URL(incoming.url)
    const result = await guard(() => {
      if (pathname === '/api/ranking') return api.ranking()
      if (pathname === '/api/rate') return api.rate()
      if (pathname === '/api/news') return api.news(incoming)
      return pathname === '/api/check' ? api.check(incoming) : api.notebook(incoming)
    })
    response.writeHead(result.status, { 'Content-Type': 'application/json' })
    response.end(await result.text())
  }

  middlewares.use((request, response, next) => {
    if (request.url?.startsWith('/api/')) void answer(request, response)
    else next()
  })
}

/** Vercel처럼 미리 만든 HTML이 있으면 그것을, 없으면 앱이 그릴 빈 HTML을 준다. */
function servePages(middlewares: Connect.Server, root: string): void {
  middlewares.use((request, _response, next) => {
    const { pathname, search } = new URL(request.url ?? '/', 'http://localhost')
    if (!/\.\w+$/.test(pathname) && !pathname.startsWith('/api/')) {
      const page = join(pathname, 'index.html')
      request.url = `${existsSync(join(root, page)) ? page : '/__spa-fallback.html'}${search}`
    }
    next()
  })
}

/** `pnpm dev`와 `pnpm preview`에서 Vercel 함수 대신 `/api`에 답한다. */
export function devApi(): Plugin {
  return {
    name: 'dev-api',
    configureServer: ({ middlewares }) => {
      serve(middlewares)
    },
    configurePreviewServer: ({ middlewares }) => {
      serve(middlewares)
      // React Router는 빌드할 때도 이 서버로 HTML을 만든다. 그때는 끼어들지 않는다.
      if (process.env.IS_RR_BUILD_REQUEST !== 'yes') servePages(middlewares, 'build/client')
    },
  }
}
