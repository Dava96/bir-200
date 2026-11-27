import { oxlint } from 'oxc-config-mantine';
import { defineConfig } from 'oxlint';

export default defineConfig({
  extends: [oxlint],
  plugins: [...new Set([...oxlint.plugins, 'oxc', 'react-perf', 'unicorn'] as const)],
  rules: {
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
