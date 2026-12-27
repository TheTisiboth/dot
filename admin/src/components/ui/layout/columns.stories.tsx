import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Fact, Facts } from '@/components/ui/display/facts'
import { Card, CardTitle } from './card'
import { Column, Columns } from './columns'

const meta: Meta<typeof Columns> = {
  title: 'Layout/Columns',
  component: Columns,
  args: {
    children: (
      <>
        <Column>
          <Card>
            <CardTitle>The question</CardTitle>
            <p>Your defender calls a pick. What happens now?</p>
          </Card>
          <Card>
            <CardTitle>Explanation</CardTitle>
            <p>Play stops, and the defender catches up the distance lost.</p>
          </Card>
        </Column>
        <Card>
          <CardTitle>About it</CardTitle>
          <Facts className="grid-cols-2">
            <Fact label="Level">Medium</Fact>
            <Fact label="Times asked">3</Fact>
          </Facts>
        </Card>
      </>
    )
  }
}
export default meta

export const Even: StoryObj<typeof Columns> = {}
export const WideFirst: StoryObj<typeof Columns> = { args: { widths: 'wideFirst' } }
