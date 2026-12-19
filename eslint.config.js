// ESLint for the web app: the browser code in src/, the service worker, the
// site Worker in site/, and the Node scripts. The API Worker in worker/ is
// its own package and isn't linted here.
import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default [
  { ignores: ['dist/', 'dist-e2e/', 'test-results/', 'worker/', '.storm-events/', '.wrangler/'] },

  js.configs.recommended,

  {
    linterOptions: { reportUnusedDisableDirectives: 'warn' },
    rules: {
      // Unused function arguments are often kept for readability; a leading
      // underscore also marks a deliberately unused variable.
      'no-unused-vars': ['error', { args: 'none', varsIgnorePattern: '^_', caughtErrors: 'none' }],
    },
  },

  // The app.
  {
    files: ['src/**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },

  // TypeScript (src/data): the data adapters and the API source list.
  ...tseslint.configs.recommended.map((c) => ({ ...c, files: ['src/**/*.ts'] })),
  {
    files: ['src/**/*.ts'],
    languageOptions: { globals: globals.browser },
    rules: {
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { args: 'none', varsIgnorePattern: '^_', caughtErrors: 'none' }],
    },
  },

  // Tests run in Node under Vitest.
  {
    files: ['src/**/*.test.{js,ts}'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },

  // The service worker.
  {
    files: ['public/sw.js'],
    languageOptions: { sourceType: 'script', globals: globals.serviceworker },
  },

  // The site Worker (Cloudflare Workers runtime).
  {
    files: ['site/**/*.js'],
    languageOptions: { globals: { ...globals.serviceworker, HTMLRewriter: 'readonly' } },
  },
  {
    files: ['site/**/*.test.js'],
    languageOptions: { globals: globals.node },
  },

  // End-to-end tests: Node, with page.evaluate() callbacks that run in the browser.
  {
    files: ['e2e/**/*.js'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },

  // Node scripts and config.
  {
    files: ['scripts/**/*.mjs', 'mock/**/*.mjs', 'test/**/*.js', 'e2e/**/*.{js,ts}', '*.config.{js,ts}'],
    languageOptions: { globals: globals.node },
  },
];
