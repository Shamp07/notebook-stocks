import { defineConfig } from 'vite'
import { reactRouter } from '@react-router/dev/vite'
import svgr from 'vite-plugin-svgr'
import devtoolsJson from 'vite-plugin-devtools-json'

// https://vite.dev/config/
export default defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [reactRouter(), svgr(), devtoolsJson()],
})
