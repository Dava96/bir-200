import { oxlint } from 'oxc-config-mantine';
import { defineConfig } from 'oxlint';

export default defineConfig({
  extends: [oxlint],
  plugins: [...new Set([...oxlint.plugins, 'jsx-a11y', 'oxc', 'react-perf', 'unicorn'] as const)],
  rules: {
    'jsx-a11y/anchor-ambiguous-text': 'warn',
    'jsx-a11y/anchor-has-content': 'warn',
    'jsx-a11y/anchor-is-valid': 'warn',
    'jsx-a11y/label-has-associated-control': 'warn',
    'jsx-a11y/mouse-events-have-key-events': 'warn',
    'jsx-a11y/no-autofocus': 'warn',
    'jsx-a11y/prefer-tag-over-role': 'warn',
    'jsx-a11y/role-has-required-aria-props': 'warn',
    'react/rules-of-hooks': 'error',
    'react/exhaustive-deps': 'warn',
    'react-perf/jsx-no-jsx-as-prop': 'warn',
    'react-perf/jsx-no-new-array-as-prop': 'warn',
    'react-perf/jsx-no-new-function-as-prop': 'warn',
    'react-perf/jsx-no-new-object-as-prop': 'warn',
  },
  overrides: [
    {
      files: ['src/features/bank-file/{amp/AmpEditor,cabinet/CabEditor}.tsx'],
      rules: { 'react-perf/jsx-no-new-function-as-prop': 'off' },
    },
  ],
  ignorePatterns: ['bindings/**', 'dist/**'],
});
