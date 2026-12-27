import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Plus } from 'lucide-react'
import { Button } from './button'

const meta: Meta<typeof Button> = { title: 'Actions/Button', component: Button, args: { children: 'Save' } }
export default meta

type Story = StoryObj<typeof Button>

export const Primary: Story = {}

export const Outline: Story = { args: { variant: 'outline', children: 'Back' } }

export const Danger: Story = { args: { variant: 'danger', children: 'Delete' } }

/** In line with fields, or in a panel. */
export const Small: Story = { args: { size: 'sm', children: 'Add the training' } }

export const WithIcon: Story = { args: { variant: 'outline', size: 'sm', icon: Plus, children: 'Add a role' } }

/** While it is being saved. */
export const Disabled: Story = { args: { disabled: true } }
