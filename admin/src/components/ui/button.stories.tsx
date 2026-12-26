import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Plus } from 'lucide-react'
import { ActionIcon } from './actionIcon'
import { Button } from './button'

const meta: Meta<typeof Button> = { title: 'Design system/Button', component: Button, args: { children: 'Save' } }
export default meta

type Story = StoryObj<typeof Button>

export const Primary: Story = {}

export const Outline: Story = { args: { variant: 'outline', children: 'Back' } }

export const Danger: Story = { args: { variant: 'danger', children: 'Delete' } }

export const Small: Story = { args: { size: 'sm', children: 'Confirm' } }

export const WithIcon: Story = { args: { variant: 'outline', size: 'sm', icon: Plus, children: 'Add a role' } }

export const Remove: Story = { args: { variant: 'danger', size: 'icon', children: <ActionIcon action="remove" /> } }

export const RemoveSmall: Story = { args: { variant: 'danger', size: 'iconSm', children: <ActionIcon action="remove" /> } }

export const Icon: Story = { args: { variant: 'outline', size: 'icon', children: <ActionIcon action="fullScreen" /> } }

export const Disabled: Story = { args: { disabled: true } }
