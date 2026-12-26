import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Hint } from './hint'

const meta: Meta<typeof Hint> = { title: 'Design system/Hint', component: Hint }
export default meta

export const Default: StoryObj<typeof Hint> = { args: { children: 'As on its website' } }
