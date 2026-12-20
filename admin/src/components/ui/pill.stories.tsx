import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Pill } from './pill'

const meta: Meta<typeof Pill> = { title: 'Design system/Pill', component: Pill, args: { children: 'Not applied yet' } }
export default meta

type Story = StoryObj<typeof Pill>

export const Neutral: Story = {}

export const Warning: Story = { args: { tone: 'warning', children: 'Waiting list' } }

export const Success: Story = { args: { tone: 'success', children: 'Confirmed, we\'re going' } }

export const Danger: Story = { args: { tone: 'danger', children: 'Cancelled' } }
