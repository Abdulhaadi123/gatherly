const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  { ignores: ['dist/*', '.expo/*', 'node_modules/*'] },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/lib/query.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@expo/vector-icons',
              message:
                "Import one set, as in '@expo/vector-icons/Ionicons': this one puts every icon font into the app.",
            },
            {
              name: '@tanstack/react-query',
              importNames: ['useQuery', 'useInfiniteQuery'],
              message:
                "Use '@/lib/query': only the screen in front refreshes when the app returns.",
            },
          ],
        },
      ],
    },
  },
]);
