import { createApi, guard } from './api.ts'
import { dynamoStore } from './dynamo.ts'
import { fetchRate } from './rate.ts'

type Api = ReturnType<typeof createApi>

let api: Api | null = null

function connect(): Api {
  api ??= createApi({
    store: dynamoStore(),
    fetchRate,
    now: Date.now,
    ownerId: process.env.OWNER_NOTEBOOK,
  })
  return api
}

const serve =
  (name: keyof Api) =>
  (request: Request): Promise<Response> =>
    guard(() => connect()[name](request))

export const notebook = serve('notebook')
export const check = serve('check')
export const news = serve('news')
export const lounge = serve('lounge')
export const rate = serve('rate')
export const ranking = serve('ranking')
