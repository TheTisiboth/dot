import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Card, CardTitle } from './card'

const meta: Meta<typeof Card> = { title: 'Layout/Card', component: Card }
export default meta

export const Default: StoryObj<typeof Card> = {
  render: () => (
    <Card className="flex max-w-sm flex-col gap-1 text-sm">
      <CardTitle className="">Next training</CardTitle>
      <p>Wed 7 Oct, 19:30</p>
      <p className="text-muted-foreground">Tempelhofer Feld</p>
    </Card>
  )
}

/** Who joins, who may and who cannot. */
export const Tones: StoryObj<typeof Card> = {
  render: () => (
    <div className="flex max-w-sm flex-col gap-3 text-sm">
      <Card tone="joining">In</Card>
      <Card tone="maybe">Maybe</Card>
      <Card tone="out">Can&apos;t join</Card>
    </div>
  )
}
