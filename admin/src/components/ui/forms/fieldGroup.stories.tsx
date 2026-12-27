import { type Meta, type StoryObj } from '@storybook/react-vite'
import { FieldGroup } from './fieldGroup'
import { Input } from './input'
import { Labelled } from './labelled'

const meta: Meta<typeof FieldGroup> = { title: 'Forms/FieldGroup', component: FieldGroup }
export default meta

export const Default: StoryObj<typeof FieldGroup> = {
  render: () => (
    <FieldGroup title="Attendance checks">
      <Labelled label="Remind the team, hours before"><Input type="number" defaultValue={24} className="w-20" /></Labelled>
      <Labelled label="Alert the trainers, hours before"><Input type="number" defaultValue={5} className="w-20" /></Labelled>
    </FieldGroup>
  )
}
