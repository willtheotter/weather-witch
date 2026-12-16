// ESLint for the web app: the browser code in src/, the service worker, the
// site Worker in site/, and the Node scripts. The API Worker in worker/ is
// its own package and isn't linted here.
import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default [
  { ignores: ['dist/', 'worker/', '.storm-events/', '.wrangler/'] },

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

  // Tests run in Node under Vitest.
  {
    files: ['src/**/*.test.js'],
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

  // Node scripts and config.
  {
    files: ['scripts/**/*.mjs', '*.config.js'],
    languageOptions: { globals: globals.node },
  },
];
