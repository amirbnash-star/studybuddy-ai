import path from 'path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname) } },
  // tsconfig keeps JSX as-is for Next, so tests need their own transform
  esbuild: { jsx: 'automatic' },
  test: {
    include: ['tests/**/*.test.ts'],
    // Each test file gets its own throwaway database
    env: { DATABASE_PATH: ':memory:' },
  },
})
