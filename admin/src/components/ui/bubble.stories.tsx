import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Bubble } from './bubble'

const meta: Meta<typeof Bubble> = { title: 'Design system/Bubble', component: Bubble, args: { text: 'Woof!', className: 'top-0 left-0' } }
export default meta

/** Fades by itself: reload the story to see it again. */
export const Default: StoryObj<typeof Bubble> = { decorators: [Story => <div className="relative h-12"><Story /></div>] }
