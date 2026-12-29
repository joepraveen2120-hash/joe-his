import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'public']),   // public: the image viewer and its ready-made libraries
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs['recommended-latest'],
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      // ESLint 9 does not count <Name /> as a use of Name, so names with a capital letter are left out
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]', argsIgnorePattern: '^[A-Z_]' }],
      // Some lists are loaded with an empty catch on purpose: the page also works without them
      'no-empty': ['error', { allowEmptyCatch: true }],
      // Only about how fast the browser reloads a page while you change its code
      'react-refresh/only-export-components': 'warn',
    },
  },
])
