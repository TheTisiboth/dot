import js from '@eslint/js'
import stylistic from '@stylistic/eslint-plugin'
import importX, { createNodeResolver } from 'eslint-plugin-import-x'
import sonarjs from 'eslint-plugin-sonarjs'
import globals from 'globals'
import tseslint from 'typescript-eslint'

const parentImports = { regex: '^\\.\\./', message: "imports across folders use the alias: '#shared/time', not '../shared/time'" }

export default tseslint.config(
  { ignores: ['dist/', '**/*.js'] },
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
          { target: ['./src/training', './src/quiz'], from: './src/adapters', message: 'features reach adapters through their ports (DOT-001)' },
          { target: ['./src/config', './src/shared'], from: './src/adapters', message: 'only app.ts and main.ts import adapters (DOT-001)' },
          { target: './src/adapters', from: ['./src/app.ts', './src/main.ts'], message: 'adapters are wired by app.ts, never the other way (DOT-001)' },
          { target: './src/training', from: './src/quiz', message: 'features never import each other (DOT-001)' },
          { target: './src/quiz', from: './src/training', message: 'features never import each other (DOT-001)' },
          { target: './src/training/domain', from: './src', except: ['./training/domain', './shared', './config'], message: 'domain/ imports its own domain, shared/ and config (DOT-001)' },
          { target: './src/training/application', from: './src', except: ['./training/domain', './training/application', './training/ports.ts', './shared', './config'], message: 'application/ imports its own domain and ports, shared/ and config (DOT-001)' },
          { target: './src/quiz/domain', from: './src', except: ['./quiz/domain', './shared', './config'], message: 'domain/ imports its own domain, shared/ and config (DOT-001)' },
          { target: './src/quiz/data', from: './src', except: ['./quiz/data', './quiz/domain'], message: 'data/ imports only its domain types (DOT-001)' },
          { target: './src/quiz/application', from: './src', except: ['./quiz/domain', './quiz/data', './quiz/application', './quiz/ports.ts', './shared', './config'], message: 'application/ imports its own domain, data and ports, shared/ and config (DOT-001)' },
          ...['telegram', 'mtproto', 'ollama', 'commands', 'scheduler', 'http'].map(adapter => (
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
    files: ['src/training/**/*.ts', 'src/quiz/**/*.ts'],
    rules: {
      // replaces the src rule above for these files, so it repeats parentImports
      'no-restricted-imports': ['error', {
        patterns: [parentImports, { regex: '^(grammy|telegram|ollama)(/|$)', message: 'features import no I/O library, they go through their ports (DOT-001)' }],
      }],
    },
  },
  {
    files: ['src/adapters/commands/**/*.ts', 'src/adapters/scheduler/**/*.ts', 'src/adapters/http/**/*.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': ['error', {
        patterns: [{ regex: '^#(training|quiz)/(domain|data)(/|$)', allowTypeImports: true, message: 'inbound adapters call use cases: domain/ and data/ give them types only (DOT-001)' }],
      }],
    },
  },
  {
    // shortcut: quiz/application still reads the clock (post time, answer timer), banned once time is a parameter there
    files: ['src/training/domain/**/*.ts', 'src/training/application/**/*.ts', 'src/quiz/domain/**/*.ts'],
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
