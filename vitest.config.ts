import path from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { alias: { '@': path.resolve('web/src'), '@shared': path.resolve('shared') } },
  test: { include: ['tests/**/*.test.ts'] },
})
