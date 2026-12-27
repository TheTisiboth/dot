import { type Meta, type StoryObj } from '@storybook/react-vite'
import { onPaper } from '../../../../.storybook/onPaper'
import { Input, Textarea } from './input'
import { Labelled } from './labelled'

const meta: Meta<typeof Input> = { title: 'Forms/Input', component: Input, decorators: [onPaper] }
export default meta

type Story = StoryObj<typeof Input>

export const Text: Story = { render: () => <Labelled label="Place"><Input defaultValue="Tempelhofer Feld" /></Labelled> }

export const Number: Story = { render: () => <Labelled label="Players needed"><Input type="number" defaultValue={8} className="w-20" /></Labelled> }

export const Multiline: Story = { render: () => <Labelled label="Explanation"><Textarea defaultValue="The thrower can call a foul." /></Labelled> }
