import { existsSync } from 'node:fs'

/** The process environment, with `.env` filling the variables left unset. */
export function readEnv(): Record<string, string | undefined> {
  if (existsSync('.env')) process.loadEnvFile()
  return process.env
}
