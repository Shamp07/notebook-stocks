import { createApi, guard } from './api.ts'
import { dynamoStore } from './dynamo.ts'
import { readRate } from './rate.ts'

let api: ReturnType<typeof createApi> | null = null

function connect() {
  api ??= createApi({ store: dynamoStore(), readRate, now: Date.now })
  return api
}

export const notebook = (request: Request): Promise<Response> =>
  guard(() => connect().notebook(request))

export const ranking = (): Promise<Response> => guard(() => connect().ranking())
