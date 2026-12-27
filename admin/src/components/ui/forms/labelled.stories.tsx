import { type Meta, type StoryObj } from '@storybook/react-vite'
import { onPaper } from '../../../../.storybook/onPaper'
import { Input } from './input'
import { Labelled } from './labelled'

const meta: Meta<typeof Labelled> = { title: 'Forms/Labelled', component: Labelled, decorators: [onPaper] }
export default meta

/** The label names the control: clicking it focuses the control. */
export const Default: StoryObj<typeof Labelled> = { render: () => <Labelled label="Place"><Input /></Labelled> }
