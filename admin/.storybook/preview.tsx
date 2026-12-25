import { type Preview } from '@storybook/react-vite'
import '@/index.css'

const preview: Preview = {
  // On the green of the pages
  decorators: [Story => <div className="ground min-h-dvh bg-primary p-6"><Story /></div>],
  parameters: { layout: 'fullscreen' }
}

export default preview
