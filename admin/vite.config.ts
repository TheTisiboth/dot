import { fileURLToPath } from 'node:url'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import basicSsl from '@vitejs/plugin-basic-ssl'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// The bot, run with `npm run dev` at the repo root
const BOT = 'http://localhost:3004'

export default defineConfig(({ mode }) => ({
  plugins: [
    tanstackRouter({ target: 'react', autoCodeSplitting: true }), react(), babel({ presets: [reactCompilerPreset()] }), tailwindcss(),
    // `npm run panel:real-telegram`: the bot's cookies are Secure, which a browser keeps over https only
    ...mode === 'telegram' ? [basicSsl()] : []
  ],
  resolve: {
    alias: {
      '#contract': fileURLToPath(new URL('../src/adapters/api/contract.ts', import.meta.url)),
      // The contract's imports: the zod schema of the settings the bot validates with
      '#config/teamSettings': fileURLToPath(new URL('../src/config/teamSettings.ts', import.meta.url)),
      // And the poll limits the quiz question schema holds to
      '#shared/pollLimits': fileURLToPath(new URL('../src/shared/pollLimits.ts', import.meta.url)),
      '@': fileURLToPath(new URL('src', import.meta.url))
    }
  },
  server: {
    // Telegram refuses localhost: with a real bot, the panel runs on dot.localtest.me
    allowedHosts: ['.localtest.me'],
    proxy: { '/rpc': BOT, '/auth': BOT, '/files': BOT }
  },
  test: { environment: 'jsdom', setupFiles: ['./src/test/setup.ts'] }
}))
