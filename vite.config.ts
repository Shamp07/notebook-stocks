import { defineConfig } from 'vite'
import { reactRouter } from '@react-router/dev/vite'
import { devApi } from './server/dev.ts'
import devtoolsJson from 'vite-plugin-devtools-json'

// https://vite.dev/config/
export default defineConfig({
  resolve: { tsconfigPaths: true },
  // 작은 글꼴 조각이 CSS에 통째로 들어가지 않게 한다.
  build: { assetsInlineLimit: 0 },
  plugins: [reactRouter(), devtoolsJson(), devApi()],
})
