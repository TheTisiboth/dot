import { type Meta, type StoryObj } from '@storybook/react-vite'
import { ActionIcon } from './actionIcon'
import { Button } from './button'

const meta: Meta<typeof Button> = { title: 'Design system/Button', component: Button, args: { children: 'Save' } }
export default meta

type Story = StoryObj<typeof Button>

export const Primary: Story = {}

export const Outline: Story = { args: { variant: 'outline', children: 'Back' } }

export const Edit: Story = { args: { variant: 'edit', children: 'Edit' } }

export const Danger: Story = { args: { variant: 'danger', children: 'Delete' } }

export const Small: Story = { args: { size: 'sm', children: 'Confirm' } }

export const Remove: Story = { args: { variant: 'remove', size: 'icon', children: <ActionIcon action="remove" /> } }

export const RemoveSmall: Story = { args: { variant: 'remove', size: 'iconSm', children: <ActionIcon action="remove" /> } }

export const Icon: Story = { args: { variant: 'outline', size: 'icon', children: <ActionIcon action="edit" /> } }

export const Disabled: Story = { args: { disabled: true } }
