import js from '@eslint/js'
import stylistic from '@stylistic/eslint-plugin'
import importX, { createNodeResolver } from 'eslint-plugin-import-x'
import sonarjs from 'eslint-plugin-sonarjs'
import globals from 'globals'
import tseslint from 'typescript-eslint'

const parentImports = { regex: '^\\.\\./', message: "imports across folders use the alias: '#shared/time', not '../shared/time'" }

// The hexagons (DOT-001)
const FEATURES = ['training', 'quiz', 'panel']

export default tseslint.config(
  { ignores: ['dist/', '**/*.js', 'src/adapters/db/generated/'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  stylistic.configs.customize({ indent: 2, quotes: 'single', semi: false, braceStyle: '1tbs' }),
  {
    linterOptions: { noInlineConfig: true },
    languageOptions: {
      globals: globals.node,
      parserOptions: { project: ['./tsconfig.json', './tsconfig.scripts.json'] },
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
      '@typescript-eslint/only-throw-error': 'error',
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
          { target: ['./src/training', './src/quiz', './src/panel'], from: './src/adapters', message: 'features reach adapters through their ports (DOT-001)' },
          { target: ['./src/config', './src/shared'], from: './src/adapters', message: 'only app.ts and main.ts import adapters (DOT-001)' },
          { target: './src/adapters', from: ['./src/app.ts', './src/main.ts'], message: 'adapters are wired by app.ts, never the other way (DOT-001)' },
          ...FEATURES.map(feature => (
            { target: `./src/${feature}`, from: FEATURES.filter(other => other !== feature).map(other => `./src/${other}`), message: 'features never import each other (DOT-001)' }
          )),
          ...['training', 'panel'].flatMap(feature => [
            { target: `./src/${feature}/domain`, from: './src', except: [`./${feature}/domain`, './shared', './config'], message: 'domain/ imports its own domain, shared/ and config (DOT-001)' },
            { target: `./src/${feature}/application`, from: './src', except: [`./${feature}/domain`, `./${feature}/application`, `./${feature}/ports.ts`, './shared', './config'], message: 'application/ imports its own domain and ports, shared/ and config (DOT-001)' },
          ]),
          { target: './src/quiz/domain', from: './src', except: ['./quiz/domain', './shared', './config'], message: 'domain/ imports its own domain, shared/ and config (DOT-001)' },
          { target: './src/quiz/data', from: './src', except: ['./quiz/data', './quiz/domain'], message: 'data/ imports only its domain types (DOT-001)' },
          { target: './src/quiz/application', from: './src', except: ['./quiz/domain', './quiz/data', './quiz/application', './quiz/ports.ts', './shared', './config'], message: 'application/ imports its own domain, data and ports, shared/ and config (DOT-001)' },
          ...['telegram', 'mtproto', 'ollama', 'db', 'commands', 'scheduler', 'http', 'api', 'oidc'].map(adapter => (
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
    files: ['src/**/*.ts', 'test/**/*.ts', 'scripts/**/*.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: [parentImports] }] },
  },
  {
    files: FEATURES.map(feature => `src/${feature}/**/*.ts`),
    rules: {
      // replaces the src rule above for these files, so it repeats parentImports
      'no-restricted-imports': ['error', {
        patterns: [parentImports, { regex: '^(grammy|telegram|ollama)(/|$)', message: 'features import no I/O library, they go through their ports (DOT-001)' }],
      }],
    },
  },
  {
    files: ['src/adapters/commands/**/*.ts', 'src/adapters/scheduler/**/*.ts', 'src/adapters/http/**/*.ts', 'src/adapters/api/**/*.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': ['error', {
        patterns: [{ regex: '^#(training|quiz|panel)/(domain|data)(/|$)', allowTypeImports: true, message: 'inbound adapters call use cases: domain/ and data/ give them types only (DOT-001)' }],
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
)
