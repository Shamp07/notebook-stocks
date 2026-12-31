import { createApi, guard } from './api.ts'
import { dynamoStore } from './dynamo.ts'
import { fetchRate } from './rate.ts'

let api: ReturnType<typeof createApi> | null = null

function connect() {
  api ??= createApi({
    store: dynamoStore(),
    fetchRate,
    now: Date.now,
    ownerId: process.env.OWNER_NOTEBOOK,
  })
  return api
}

export const notebook = (request: Request): Promise<Response> =>
  guard(() => connect().notebook(request))

export const check = (request: Request): Promise<Response> => guard(() => connect().check(request))

export const news = (request: Request): Promise<Response> => guard(() => connect().news(request))

export const rate = (): Promise<Response> => guard(() => connect().rate())

export const ranking = (): Promise<Response> => guard(() => connect().ranking())
