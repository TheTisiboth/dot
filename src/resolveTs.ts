import { registerHooks } from 'node:module'

// Node adds no extension to a relative import; the `#` aliases of package.json have theirs (DOT-020)
registerHooks({
  resolve: (specifier, context, nextResolve) => {
    const isOurs = /^\.\.?\//.test(specifier) && !specifier.endsWith('.ts') && context.parentURL?.endsWith('.ts')
    return nextResolve(isOurs ? `${specifier}.ts` : specifier, context)
  }
})
