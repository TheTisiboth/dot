import 'dotenv/config'
import { defineConfig } from 'prisma/config'

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Unset where no database is reached: prisma generate in CI and the Docker build
  datasource: { url: process.env.DATABASE_URL ?? '' }
})
