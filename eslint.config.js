import { readdirSync } from 'node:fs'
import js from '@eslint/js'
import stylistic from '@stylistic/eslint-plugin'
import importX, { createNodeResolver } from 'eslint-plugin-import-x'
import sonarjs from 'eslint-plugin-sonarjs'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import react from '@eslint-react/eslint-plugin'
import reactHooks from 'eslint-plugin-react-hooks'
import reactYouMightNotNeedAnEffect from 'eslint-plugin-react-you-might-not-need-an-effect'
import testingLibrary from 'eslint-plugin-testing-library'
import pluginQuery from '@tanstack/eslint-plugin-query'
import pluginRouter from '@tanstack/eslint-plugin-router'

const parentImports = { regex: '^\\.\\./', message: "imports across folders use the alias: '#shared/time', not '../shared/time'" }

// The hexagons (DOT-001)
const FEATURES = ['training', 'quiz', 'tournament', 'tactic', 'panel', 'sharedCalendar']

const PANEL = './admin/src'
const PANEL_FEATURES = readdirSync(`${import.meta.dirname}/admin/src/features`)
// Rules that both React plugins have: React's own are kept, they know the Compiler
const REACT_TWINS = Object.keys(react.configs['disable-conflict-eslint-plugin-react-hooks'].rules).map(rule => rule.replace('react-hooks/', '@eslint-react/'))

export default tseslint.config(
  { ignores: ['.claude/', 'dist/', '**/*.js', 'src/adapters/db/generated/', 'admin/dist/', 'admin/storybook-static/', 'admin/src/routeTree.gen.ts'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  stylistic.configs.customize({ indent: 2, quotes: 'single', semi: false, braceStyle: '1tbs' }),
  {
    linterOptions: { noInlineConfig: true },
    languageOptions: {
      globals: globals.node,
      parserOptions: { project: ['./tsconfig.json'] },
    },
    plugins: { 'import-x': importX, sonarjs },
    settings: { 'import-x/resolver-next': [createNodeResolver({ extensions: ['.ts'], tsconfig: { configFile: `${import.meta.dirname}/tsconfig.json` } })] },
    rules: {
      '@stylistic/quotes': ['error', 'single', { avoidEscape: true }],
      // whitespace only: the code mixes these, and a style churn is not worth a diff
      '@stylistic/arrow-parens': 'off',
      '@stylistic/comma-dangle': 'off',
      '@stylistic/member-delimiter-style': 'off',
      '@stylistic/list-style': 'off',
      '@stylistic/max-statements-per-line': 'off',
      'no-useless-escape': 'error',
      'no-throw-literal': 'off',
      // A loader or a component throws TanStack Router's notFound(), as its docs do
      '@typescript-eslint/only-throw-error': ['error', { allow: [{ from: 'package', package: '@tanstack/router-core', name: 'NotFoundError' }] }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/no-unused-expressions': 'off',
      'prefer-const': 'error',
      'no-var': 'error',
      '@typescript-eslint/consistent-type-imports': ['error', {
        prefer: 'type-imports',
        fixStyle: 'inline-type-imports',
      }],
      'import-x/extensions': ['error', 'never'],
      'import-x/no-useless-path-segments': ['error', { noUselessIndex: true }],
      'import-x/no-restricted-paths': ['error', {
        zones: [
          { target: './src/shared', from: './src', except: ['./shared'], message: 'shared/ knows no feature (DOT-001)' },
          { target: FEATURES.map(feature => `./src/${feature}`), from: './src/adapters', message: 'features reach adapters through their ports (DOT-001)' },
          { target: ['./src/config', './src/shared'], from: './src/adapters', message: 'only app.ts and main.ts import adapters (DOT-001)' },
          { target: './src/adapters', from: ['./src/app.ts', './src/main.ts'], message: 'adapters are wired by app.ts, never the other way (DOT-001)' },
          ...FEATURES.map(feature => (
            { target: `./src/${feature}`, from: FEATURES.filter(other => other !== feature).map(other => `./src/${other}`), message: 'features never import each other (DOT-001)' }
          )),
          ...['training', 'tournament', 'tactic', 'panel', 'sharedCalendar'].flatMap(feature => [
            { target: `./src/${feature}/domain`, from: './src', except: [`./${feature}/domain`, './shared', './config'], message: 'domain/ imports its own domain, shared/ and config (DOT-001)' },
            { target: `./src/${feature}/application`, from: './src', except: [`./${feature}/domain`, `./${feature}/application`, `./${feature}/ports.ts`, './shared', './config'], message: 'application/ imports its own domain and ports, shared/ and config (DOT-001)' },
          ]),
          { target: './src/quiz/domain', from: './src', except: ['./quiz/domain', './shared', './config'], message: 'domain/ imports its own domain, shared/ and config (DOT-001)' },
          { target: './src/quiz/data', from: './src', except: ['./quiz/data', './quiz/domain'], message: 'data/ imports only its domain types (DOT-001)' },
          { target: './src/quiz/application', from: './src', except: ['./quiz/domain', './quiz/data', './quiz/application', './quiz/ports.ts', './shared', './config'], message: 'application/ imports its own domain, data and ports, shared/ and config (DOT-001)' },
          ...['telegram', 'ollama', 'db', 'commands', 'scheduler', 'http', 'api', 'oidc', 'caldav', 'files'].map(adapter => (
            { target: `./src/adapters/${adapter}`, from: './src/adapters', except: [`./${adapter}`], message: 'adapters never import each other (DOT-001)' }
          )),
        ],
      }],
      'sonarjs/cognitive-complexity': ['error', 15],
      'sonarjs/no-duplicate-string': ['error', { threshold: 3 }],
      'sonarjs/no-identical-functions': 'error',
      'sonarjs/no-duplicated-branches': 'error',
    },
  },
  {
    files: ['src/**/*.ts', 'test/**/*.ts', 'prisma.config.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: [parentImports] }] },
  },
  {
    files: FEATURES.map(feature => `src/${feature}/**/*.ts`),
    rules: {
      // replaces the src rule above for these files, so it repeats parentImports
      'no-restricted-imports': ['error', {
        patterns: [parentImports, { regex: '^(grammy|ollama)(/|$)', message: 'features import no I/O library, they go through their ports (DOT-001)' }],
      }],
    },
  },
  {
    files: ['src/adapters/commands/**/*.ts', 'src/adapters/scheduler/**/*.ts', 'src/adapters/http/**/*.ts', 'src/adapters/api/**/*.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': ['error', {
        patterns: [{ regex: '^#(training|quiz|tournament|tactic|panel)/(domain|data)(/|$)', allowTypeImports: true, message: 'inbound adapters call use cases: domain/ and data/ give them types only (DOT-001)' }],
      }],
    },
  },
  {
    files: FEATURES.flatMap(feature => [`src/${feature}/domain/**/*.ts`, `src/${feature}/application/**/*.ts`]),
    rules: {
      'no-restricted-syntax': ['error',
        { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: 'the core never reads the clock: time is a parameter (DOT-001, DOT-002)' },
        { selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']", message: 'the core never reads the clock: time is a parameter (DOT-001, DOT-002)' },
      ],
    },
  },
  {
    files: ['test/**/*.ts'],
    rules: { 'sonarjs/no-duplicate-string': 'off' },
  },
  // The panel (DOT-015): the Compiler's rules, no needless effect, TanStack's rules
  {
    files: ['admin/**/*.{ts,tsx}'],
    extends: [
      react.configs['strict-typescript'],
      reactHooks.configs.flat.recommended,
      reactYouMightNotNeedAnEffect.configs.strict,
      ...pluginQuery.configs['flat/recommended'],
      ...pluginRouter.configs['flat/recommended'],
    ],
    languageOptions: { globals: globals.browser, parserOptions: { project: ['./admin/tsconfig.json'] } },
    settings: { 'import-x/resolver-next': [createNodeResolver({ extensions: ['.ts', '.tsx'], tsconfig: { configFile: `${import.meta.dirname}/admin/tsconfig.json` } })] },
    rules: {
      ...Object.fromEntries(REACT_TWINS.map(rule => [rule, 'off'])),
      // The Compiler memoizes them
      '@eslint-react/no-unstable-context-value': 'off',
      '@eslint-react/no-unstable-default-props': 'off',
      // Our lists whose items have no id are only read, or hold no state of their own
      '@eslint-react/no-array-index-key': 'off',
      'no-restricted-imports': ['error', {
        patterns: [
          { regex: '^(\\.\\./)+src/', message: 'admin/ imports only the API contract from src/, as #contract (DOT-014)' },
          { regex: '^#(?!contract$)', message: 'admin/ imports only the API contract from src/, as #contract (DOT-014)' },
        ],
      }],
      // replaces the zones of src/ above, which hold no file of the panel
      'import-x/no-restricted-paths': ['error', {
        zones: [
          { target: `${PANEL}/lib`, from: PANEL, except: ['./lib'], message: 'lib/ knows nothing of the panel (DOT-021)' },
          { target: `${PANEL}/components`, from: PANEL, except: ['./components', './lib', './assets'], message: 'the design system knows no feature (DOT-021)' },
          ...PANEL_FEATURES.map(feature => (
            { target: `${PANEL}/features/${feature}`, from: PANEL, except: [`./features/${feature}`, './components', './lib', './assets'], message: 'a feature imports no other: a route puts them together (DOT-021)' }
          )),
          { target: `${PANEL}/app`, from: [`${PANEL}/routes`, `${PANEL}/features`], message: 'app/ is around the pages, it knows none (DOT-021)' },
        ],
      }],
    },
  },
  // The one place that shows HTML: the bot's own reply, which it escaped itself (DOT-004)
  {
    files: ['admin/src/features/quiz/questionDetails.tsx'],
    rules: { '@eslint-react/dom-no-dangerously-set-innerhtml': 'off' },
  },
  // One thing per function; a file may hold several that belong together (DOT-022)
  {
    files: ['admin/src/**/*.{ts,tsx}'],
    ignores: ['admin/src/test/**', 'admin/src/**/*.stories.tsx'],
    rules: {
      'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 50, skipBlankLines: true, skipComments: true }],
    },
  },
  // Markup takes lines without adding logic
  {
    files: ['admin/src/**/*.tsx'],
    ignores: ['admin/src/test/**', 'admin/src/**/*.stories.tsx'],
    rules: { 'max-lines-per-function': ['error', { max: 80, skipBlankLines: true, skipComments: true }] },
  },
  // The panel's tests use it as people do (DOT-023)
  {
    files: ['admin/src/test/**/*.tsx'],
    extends: [testingLibrary.configs['flat/react']],
    rules: { 'testing-library/prefer-user-event': 'error' },
  },
  // The scene and the charts are drawings, hidden from screen readers: no role finds their parts
  {
    files: ['layout', 'kite', 'attendance', 'quizStats'].map(name => `admin/src/test/${name}.test.tsx`),
    rules: { 'testing-library/no-container': 'off', 'testing-library/no-node-access': 'off' },
  },
  // The panel's pages take their fields from the design system, which alone wraps the browser's (DOT-017)
  {
    files: ['admin/src/**/*.tsx'],
    ignores: ['admin/src/components/ui/**'],
    rules: {
      'no-restricted-syntax': ['error', {
        selector: 'JSXOpeningElement[name.name=/^(input|select|textarea)$/]',
        message: 'Use the design system in components/ui (Input, Select, DatePicker, TimePicker, Checkbox…), never the browser\'s field (DOT-017)',
      }],
    },
  },
)
