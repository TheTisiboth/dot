import { type Meta, type StoryObj } from '@storybook/react-vite'
import { onPaper } from '../../../../.storybook/onPaper'
import { Tooltip } from './tooltip'

const meta: Meta<typeof Tooltip> = { title: 'Feedback/Tooltip', component: Tooltip, decorators: [onPaper], args: { children: 'Male-matching player' } }
export default meta

/** Spells out a short word; on a phone, a tap shows it. */
export const OnHover: StoryObj<typeof Tooltip> = {
  render: args => (
    <span role="img" tabIndex={0} aria-label="MMP, Male-matching player" className="group relative mt-8 inline-flex underline decoration-dotted underline-offset-4">
      MMP
      <Tooltip {...args} />
    </span>
  )
}
