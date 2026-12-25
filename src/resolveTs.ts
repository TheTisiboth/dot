import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'

// Node completes no relative import: `./files` is files.ts, or files/index.ts. The `#` aliases of package.json are complete (DOT-020)
registerHooks({
  resolve: (specifier, context, nextResolve) => {
    const { parentURL } = context
    if (!/^\.\.?\//.test(specifier) || specifier.endsWith('.ts') || !parentURL?.endsWith('.ts')) return nextResolve(specifier, context)
    return nextResolve(existsSync(new URL(`${specifier}.ts`, parentURL)) ? `${specifier}.ts` : `${specifier}/index.ts`, context)
  }
})
