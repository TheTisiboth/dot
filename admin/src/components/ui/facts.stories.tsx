import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Card } from './card'
import { Fact, Facts } from './facts'

const meta: Meta<typeof Facts> = { title: 'Design system/Facts', component: Facts }
export default meta

export const Default: StoryObj<typeof Facts> = {
  render: () => (
    <Card className="max-w-sm text-sm">
      <Facts className="grid-cols-2">
        <Fact label="Division">Mixed</Fact>
        <Fact label="Surface">Grass</Fact>
        <Fact label="Team fee">250 €</Fact>
      </Facts>
    </Card>
  )
}
