import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Button } from './button'
import { Card } from './card'
import { Page } from './page'
import { Pill } from './pill'

const meta: Meta<typeof Page> = { title: 'Design system/Page', component: Page }
export default meta

export const Default: StoryObj<typeof Page> = {
  args: {
    title: 'Goose Cup',
    beside: <Pill tone="warning">Waiting list</Pill>,
    actions: <Button variant="outline" size="sm">Edit</Button>,
    children: <Card>In Göttingen</Card>
  }
}
