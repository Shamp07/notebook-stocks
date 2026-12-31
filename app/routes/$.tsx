import { LostPage } from '../components/LostPage'
import { hiddenMeta } from '../lib/seo'
import type { Route } from './+types/$'

export const meta: Route.MetaFunction = () => hiddenMeta('없는 쪽')

export default function Missing() {
  return <LostPage isMissing />
}
