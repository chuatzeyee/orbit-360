import nx from '@nx/eslint-plugin';
import baseConfig from '../../eslint.config.mjs';

export default [
  ...nx.configs['flat/angular'],
  ...nx.configs['flat/angular-template'],
  ...baseConfig,
  {
    files: ['**/*.ts'],
    rules: {
      '@angular-eslint/directive-selector': [
        'error',
        {
          type: 'attribute',
          prefix: 'app',
          style: 'camelCase',
        },
      ],
      '@angular-eslint/component-selector': [
        'error',
        {
          type: 'element',
          prefix: 'app',
          style: 'kebab-case',
        },
      ],
    },
  },
  // What ships holds nothing of the demonstration: only the test-only door,
  // the demonstration's own files, specs and test harnesses may reach it.
  {
    files: ['src/**/*.ts'],
    ignores: [
      '**/*.spec.ts',
      '**/*.testing.ts',
      '**/*.harness.ts',
      '**/testing/**',
      '**/demo/**',
      '**/fixture/*.fixture.ts',
      '**/fixture/fixture-footer-tools.component.ts',
      '**/backend/demo-*.ts',
      '**/backend/follow-other-tabs.ts',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '**/backend/demo/**',
                './demo/**',
                '**/backend/demo-*',
                './demo-*',
                '**/follow-other-tabs',
                '**/auth/demo/**',
                '**/fixture-door.fixture',
                '**/fixture-footer-tools.component',
                '@orbit360/engine/sample',
              ],
              message:
                'The demonstration is not part of the shipped build. Reach it through core/fixture/fixture-door.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.html'],
    // Override or add rules here
    rules: {},
  },
];
