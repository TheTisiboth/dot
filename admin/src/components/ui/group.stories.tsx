import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Group } from './group'
import { Input } from './input'
import { Labelled } from './labelled'

const meta: Meta<typeof Group> = { title: 'Design system/Group', component: Group }
export default meta

export const Default: StoryObj<typeof Group> = {
  render: () => (
    <Group title="Attendance checks">
      <Labelled label="Remind the team, hours before"><Input type="number" defaultValue={24} className="w-20" /></Labelled>
      <Labelled label="Alert the trainers, hours before"><Input type="number" defaultValue={5} className="w-20" /></Labelled>
    </Group>
  )
}
