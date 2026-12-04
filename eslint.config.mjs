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
    },
  },
];

export default config;
