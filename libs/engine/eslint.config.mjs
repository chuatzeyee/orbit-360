import baseConfig from '../../eslint.config.mjs';

// The engine is pure: the contract, zod and its own files. Nothing of a
// framework, a database, a cloud service or the platform it runs on.
const ONLY = {
  patterns: [
    {
      regex: '^(?!\\.{1,2}(/|$)|@orbit360/contract$|zod$)',
      message:
        'The engine may import @orbit360/contract, zod and its own files only.',
    },
  ],
};
// A spec may also take the platform digest, as the reference its own is held against.
const ONLY_IN_SPECS = {
  patterns: [
    {
      ...ONLY.patterns[0],
      regex: '^(?!\\.{1,2}(/|$)|@orbit360/contract$|zod$|node:crypto$)',
    },
  ],
};

export default [
  ...baseConfig,
  {
    files: ['**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', ONLY],
      'no-restricted-globals': [
        'error',
        { name: 'process', message: 'The engine does not read its platform.' },
        { name: 'Buffer', message: 'The engine does not read its platform.' },
        { name: 'require', message: 'The engine does not read its platform.' },
      ],
    },
  },
  {
    files: ['**/*.spec.ts'],
    rules: { 'no-restricted-imports': ['error', ONLY_IN_SPECS] },
  },
  {
    files: ['**/*.json'],
    rules: {
      '@nx/dependency-checks': [
        'error',
        {
          // The contract is read through the workspace's path alias.
          ignoredDependencies: ['@orbit360/contract'],
          ignoredFiles: ['{projectRoot}/eslint.config.{js,cjs,mjs,ts,cts,mts}'],
        },
      ],
    },
    languageOptions: {
      parser: await import('jsonc-eslint-parser'),
    },
  },
];
