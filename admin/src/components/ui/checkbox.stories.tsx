import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Checkbox, CheckboxLine, Radio } from './checkbox'

const meta: Meta<typeof Checkbox> = { title: 'Design system/Checkbox', component: Checkbox }
export default meta

type Story = StoryObj<typeof Checkbox>

export const Checkboxes: Story = {
  render: () => (
    <div className="flex flex-col gap-2 text-sm">
      <label className="flex items-center gap-2">
        <Checkbox defaultChecked />
        Outdoor
      </label>
      <label className="flex items-center gap-2">
        <Checkbox />
        Indoor
      </label>
      <label className="flex items-center gap-2">
        <Checkbox disabled />
        Not for now
      </label>
    </div>
  )
}

export const Radios: Story = {
  render: () => (
    <fieldset className="flex flex-col gap-2 text-sm">
      <legend>Matching</legend>
      <label className="flex items-center gap-2">
        <Radio name="matching" defaultChecked />
        FMP
      </label>
      <label className="flex items-center gap-2">
        <Radio name="matching" />
        MMP
      </label>
    </fieldset>
  )
}

export const WithHint: Story = { render: () => <CheckboxLine label="Remind the team to apply" hint="Only while the team has not applied yet." defaultChecked /> }
