import { existsSync } from 'node:fs'
import { defineConfig } from 'prisma/config'

if (existsSync('.env')) process.loadEnvFile()

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Unset where no database is reached: prisma generate in CI and the Docker build
  datasource: { url: process.env.DATABASE_URL ?? '' }
})
