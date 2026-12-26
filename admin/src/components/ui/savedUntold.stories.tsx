import { type Meta, type StoryObj } from '@storybook/react-vite'
import { SavedUntold } from './savedUntold'

const meta: Meta<typeof SavedUntold> = { title: 'Design system/SavedUntold', component: SavedUntold }
export default meta

export const Default: StoryObj<typeof SavedUntold> = { args: { children: 'tell the team: write to them in the team chat.', link: <a href="#saved" className="link">Open the tournament</a> } }
