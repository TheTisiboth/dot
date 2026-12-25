import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Speech } from './speech'

const meta: Meta<typeof Speech> = { title: 'Design system/Speech', component: Speech }
export default meta

type Story = StoryObj<typeof Speech>

export const Short: Story = { args: { children: 'No tournament ahead. Add the next one!' } }

export const Several: Story = {
  args: {
    children: (
      <>
        <h2 className="font-semibold">Next training</h2>
        <p className="font-ink text-4xl">Tue 5 Jan, 20:30</p>
        <p>Park Arena</p>
      </>
    )
  }
}
