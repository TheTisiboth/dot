import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Switch } from './switch'

const meta: Meta<typeof Switch> = { title: 'Design system/Switch', component: Switch }
export default meta

export const Switches: StoryObj<typeof Switch> = {
  render: () => (
    <div className="flex flex-col gap-2 text-sm">
      <label className="flex items-center gap-2">
        <Switch defaultChecked />
        Post quiz questions
      </label>
      <label className="flex items-center gap-2">
        <Switch />
        Post new tactics
      </label>
      <label className="flex items-center gap-2">
        <Switch disabled />
        Not for now
      </label>
    </div>
  )
}
