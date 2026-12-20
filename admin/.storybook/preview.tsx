import { type Preview } from '@storybook/react-vite'
import '@/index.css'

const preview: Preview = {
  // On the paper of the pages, not the green around them
  decorators: [Story => <div className="min-h-dvh bg-background p-6"><Story /></div>],
  parameters: { layout: 'fullscreen' }
}

export default preview
