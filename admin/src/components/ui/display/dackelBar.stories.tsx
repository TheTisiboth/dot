import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Card, CardTitle } from '@/components/ui/layout/card'
import { DackelBar } from './dackelBar'

const NEEDED = 8

/** Players in for a training: the bar is only drawn, the words under it say it. */
const meta: Meta<{ players: number }> = {
  title: 'Display/DackelBar',
  argTypes: { players: { control: { type: 'range', min: 0, max: 12 } } },
  render: ({ players }) => (
    <Card className="max-w-lg text-sm">
      <CardTitle>Next training</CardTitle>
      <DackelBar share={players / NEEDED} />
      <p className="mt-1 text-base font-semibold">{`${players} players in (${NEEDED} needed)`}</p>
    </Card>
  )
}
export default meta
type Story = StoryObj<typeof meta>

export const NobodyYet: Story = { args: { players: 0 } }
export const Halfway: Story = { args: { players: 4 } }
export const Enough: Story = { args: { players: 10 } }
