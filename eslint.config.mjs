// Lint rules: catch likely mistakes (unused or undefined names) across the engine, UI, desktop and
// tests.
import js from '@eslint/js';
import globals from 'globals';
import importX from 'eslint-plugin-import-x';

export default [
  { ignores: ['dist/', 'node_modules/', 'bench/'] },
  js.configs.recommended,
  {
    files: ['src/**/*.js'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: { ...globals.browser } },
  },
  {
    files: ['desktop/**/*.mjs', 'test/**/*.js', 'e2e/**/*.mjs', 'tools/**/*.mjs', '*.mjs'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: { ...globals.node } },
  },
  {
    files: ['desktop/**/*.cjs'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'commonjs', globals: { ...globals.node } },
  },
  {
    // Files must depend in one direction: no file may import, directly or through others, a file
    // that imports it. See src/ui/state.js for how the screen code avoids that.
    files: ['src/**/*.js'],
    plugins: { 'import-x': importX },
    rules: { 'import-x/no-cycle': 'error' },
  },
  {
    // The engine never touches the screen (CLAUDE.md): it may not import from src/ui.
    files: ['src/engine/**/*.js'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['../ui/*'], message: 'The engine may not import screen code.' }] },
      ],
    },
  },
  {
    rules: {
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      // Lines of 100 characters or fewer (CLAUDE.md). Prettier wraps code; this catches the text,
      // comments and templates it leaves alone. Web addresses and regular expressions cannot be
      // split safely.
      'max-len': ['error', { code: 100, ignoreUrls: true, ignoreRegExpLiterals: true }],
    },
  },
  {
    // In tests, text and templates hold page scripts the tests run in the app, and file fixtures:
    // they read best whole. Code and comments in tests still keep to 100.
    files: ['test/**/*.js', 'e2e/**/*.mjs'],
    rules: {
      'max-len': [
        'error',
        {
          code: 100,
          ignoreUrls: true,
          ignoreRegExpLiterals: true,
          ignoreStrings: true,
          ignoreTemplateLiterals: true,
        },
      ],
    },
  },
];
