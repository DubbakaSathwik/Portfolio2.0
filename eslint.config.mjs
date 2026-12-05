import next from 'eslint-config-next';
import nextTs from 'eslint-config-next/typescript';
import prettier from 'eslint-config-prettier';

const config = [
  { ignores: ['.next/**', 'design/**', 'public/**', 'coverage/**', 'playwright-report/**', 'next-env.d.ts'] },
  ...next,
  ...nextTs,
  prettier,
  {
    rules: {
      'no-console': ['error', { allow: ['warn', 'error', 'info'] }],
      eqeqeq: ['error', 'smart'],
      // `_admin` / `_a` parameters are capability tokens: required so only authorized callers can call the function.
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
];

export default config;
