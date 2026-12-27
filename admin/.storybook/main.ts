import { defineMain } from '@storybook/react-vite/node'

// On the panel's own Vite config: same aliases, Tailwind and React Compiler as the pages
export default defineMain({
  framework: '@storybook/react-vite',
  stories: ['../src/components/ui/**/*.stories.tsx']
})
