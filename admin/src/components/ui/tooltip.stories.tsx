import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Tooltip } from './tooltip'

const meta: Meta<typeof Tooltip> = { title: 'Design system/Tooltip', component: Tooltip, args: { children: 'Change time or place' } }
export default meta

export const OnHover: StoryObj<typeof Tooltip> = {
  render: args => (
    <button type="button" className="group relative mt-8 underline">
      Hover or focus me
      <Tooltip {...args} />
    </button>
  )
}
