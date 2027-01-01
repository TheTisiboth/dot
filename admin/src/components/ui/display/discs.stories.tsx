import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Card, CardTitle } from '@/components/ui/layout/card'
import { Discs } from './discs'

/** Players in for a training, while there are too few: the discs are only drawn, the words above them say it. */
const meta: Meta<typeof Discs> = {
  title: 'Display/Discs',
  component: Discs,
  argTypes: { filled: { control: { type: 'range', min: 0, max: 12 } }, total: { control: { type: 'range', min: 1, max: 20 } } },
  render: ({ filled, total }) => (
    <Card className="max-w-lg text-sm">
      <CardTitle>Next training</CardTitle>
      <p className="mb-2 text-base font-semibold">{`${filled} of ${total} players in`}</p>
      <Discs filled={filled} total={total} />
    </Card>
  )
}
export default meta
type Story = StoryObj<typeof meta>

export const NobodyYet: Story = { args: { filled: 0, total: 8 } }
export const SomeIn: Story = { args: { filled: 5, total: 8 } }
export const SeveralRows: Story = { args: { filled: 11, total: 20 } }
