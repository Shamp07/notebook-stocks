import { LostPage } from '../components/LostPage'
import type { Route } from './+types/$'

export const meta: Route.MetaFunction = () => [{ title: '없는 쪽 - 공책 주식' }]

export default function Missing() {
  return <LostPage isMissing />
}
