import type { IncomingMessage, ServerResponse } from 'node:http'
import { text } from 'node:stream/consumers'

import type { Connect, Plugin } from 'vite'

import { createApi, guard } from './api.ts'
import { dynamoStore } from './dynamo.ts'
import { readRate } from './rate.ts'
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
  const api = createApi({ store, readRate, now: Date.now })

  const answer = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    const incoming = await toRequest(request)
    const { pathname } = new URL(incoming.url)
    const result = await guard(() =>
      pathname === '/api/ranking' ? api.ranking() : api.notebook(incoming),
    )
    response.writeHead(result.status, { 'Content-Type': 'application/json' })
    response.end(await result.text())
  }

  middlewares.use((request, response, next) => {
    if (request.url?.startsWith('/api/')) void answer(request, response)
    else next()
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
    },
  }
}
