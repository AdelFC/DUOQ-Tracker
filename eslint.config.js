import eslint from '@eslint/js'
import prettierConfig from 'eslint-config-prettier'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist/', 'coverage/', 'data/', '**/*.cjs'] },
  eslint.configs.recommended,
  tseslint.configs.recommended,
  prettierConfig,
  {
    rules: {
      eqeqeq: 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      // Dette existante : à résorber progressivement, sans en ajouter
      '@typescript-eslint/no-explicit-any': 'warn',
    },
  },
  {
    files: ['src/tests/**'],
    rules: { '@typescript-eslint/no-explicit-any': 'off' },
  }
)
