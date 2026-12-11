import { execSync } from 'node:child_process'
import { defineConfig } from 'vitest/config'

// Pruebas de seguridad contra el Supabase LOCAL (Docker). Nunca contra producción.
const status = JSON.parse(execSync('npx supabase status -o json', { cwd: '..', stdio: ['ignore', 'pipe', 'ignore'] }).toString())

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['db-tests/**/*.test.ts'],
    testTimeout: 30000,
    hookTimeout: 60000,
    fileParallelism: false,
    env: {
      SB_URL: status.API_URL,
      SB_ANON: status.ANON_KEY,
      SB_SERVICE: status.SERVICE_ROLE_KEY,
      SB_DB_URL: status.DB_URL,
    },
  },
})
