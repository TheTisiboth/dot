import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Refusal } from './refusal'

const meta: Meta<typeof Refusal> = { title: 'Design system/Refusal', component: Refusal, args: { error: new Error('This training is already cancelled') } }
export default meta

export const Default: StoryObj<typeof Refusal> = {}
