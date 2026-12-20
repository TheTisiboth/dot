import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Alert } from './alert'

const meta: Meta<typeof Alert> = { title: 'Design system/Alert', component: Alert, args: { children: 'Saved, but the bot could not tell the team: write to them in the team chat.' } }
export default meta

export const Default: StoryObj<typeof Alert> = {}
