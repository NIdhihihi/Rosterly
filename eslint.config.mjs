import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const NO_PRISMA = ['@prisma/client', '@prisma/*', '**/generated/prisma/**'];
const NO_REPOSITORIES = ['**/repositories/**', '@/repositories/**', '../repositories/**'];
const NO_SERVICES = ['**/services/**', '@/services/**', '../services/**'];
const NO_DOMAIN = ['**/domain/**', '@/domain/**', '../domain/**'];
const NO_SEED = ['**/seed/**', 'seed/**', '../seed/**'];
const NO_UI_INTERNAL = [
  '**/app/**',
  '@/app/**',
  '**/features/**',
  '@/features/**',
  '**/components/**',
  '@/components/**',
];

const restricted = (patterns) => [
  'error',
  { patterns: patterns.map((group) => ({ group: [group] })) },
];

const config = [
  {
    ignores: [
      'node_modules/**',
      '.next/**',
      'out/**',
      'dist/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**',
      'src/generated/**',
      '.github/modernize/.runtime/**',
      'next-env.d.ts',
      '.freebuff/**',
    ],
  },
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  // Rule 1: src/domain is pure. Only other src/domain files.
  {
    files: ['src/domain/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': restricted([
        ...NO_PRISMA,
        ...NO_REPOSITORIES,
        ...NO_SERVICES,
        ...NO_UI_INTERNAL,
        ...NO_SEED,
        '**/lib/**',
        '@/lib/**',
        '**/types/**',
        '@/types/**',
        '**/utils/**',
        '@/utils/**',
        'react',
        'react-dom',
        'react/*',
        'next',
        'next/*',
        'zod',
        'node:*',
        'fs',
        'fs/*',
        'path',
        'path/*',
        'http',
        'https',
        'crypto',
        'os',
        'child_process',
        'process',
        '**/actions/**',
      ]),
    },
  },
  // Rule 6: src/lib never imports domain scheduling logic. Only rateLimiter may use a repository.
  {
    files: ['src/lib/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': restricted([
        ...NO_PRISMA,
        ...NO_REPOSITORIES,
        ...NO_SERVICES,
        ...NO_DOMAIN,
        ...NO_UI_INTERNAL,
        ...NO_SEED,
      ]),
    },
  },
  {
    files: ['src/lib/rateLimiter.ts'],
    rules: {
      'no-restricted-imports': restricted([
        ...NO_PRISMA,
        ...NO_SERVICES,
        ...NO_DOMAIN,
        ...NO_UI_INTERNAL,
        ...NO_SEED,
      ]),
    },
  },
  // Rule 2: only repositories import Prisma. Repositories hold no scheduling rules.
  {
    files: ['src/repositories/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': restricted([
        ...NO_SERVICES,
        ...NO_DOMAIN,
        ...NO_UI_INTERNAL,
        ...NO_SEED,
      ]),
    },
  },
  // Rule 3: route handlers are thin. No Prisma, no repositories, no business logic.
  {
    files: ['src/app/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': restricted([...NO_PRISMA, ...NO_REPOSITORIES, ...NO_SEED]),
    },
  },
  // Rule 4: services orchestrate; they do not contain scheduling rules.
  {
    files: ['src/services/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': restricted([...NO_PRISMA, ...NO_UI_INTERNAL, ...NO_SEED]),
    },
  },
  // Rule 5: UI never imports repositories, Prisma or services.
  {
    files: ['src/features/**/*.{ts,tsx}', 'src/components/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': restricted([
        ...NO_PRISMA,
        ...NO_REPOSITORIES,
        ...NO_SERVICES,
        ...NO_SEED,
      ]),
    },
  },
  // Clean layer for shared types and small helpers.
  {
    files: ['src/types/**/*.{ts,tsx}', 'src/utils/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': restricted([
        ...NO_PRISMA,
        ...NO_REPOSITORIES,
        ...NO_SERVICES,
        ...NO_DOMAIN,
        ...NO_UI_INTERNAL,
        ...NO_SEED,
      ]),
    },
  },
  // Rule 7: seed files are data only; runtime code never imports them.
  {
    files: ['seed/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': restricted([
        ...NO_PRISMA,
        ...NO_REPOSITORIES,
        ...NO_SERVICES,
        ...NO_DOMAIN,
        ...NO_UI_INTERNAL,
        '**/lib/**',
        '@/lib/**',
      ]),
    },
  },
];

export default config;
