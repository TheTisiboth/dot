import { type Meta, type StoryObj } from '@storybook/react-vite'
import { CARD } from './card'
import { DackelBar } from './dackelBar'

const meta: Meta<typeof DackelBar> = { title: 'Design system/DackelBar', component: DackelBar, decorators: [Story => <div className={CARD}><Story /></div>] }
export default meta

type Story = StoryObj<typeof DackelBar>

export const NobodyYet: Story = { args: { share: 0 } }
export const Halfway: Story = { args: { share: 0.5 } }
export const Enough: Story = { args: { share: 1.2 } }
