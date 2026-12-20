import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Input } from './input'
import { Labelled } from './labelled'

const meta: Meta<typeof Labelled> = { title: 'Design system/Labelled', component: Labelled }
export default meta

/** The label names the control: clicking it focuses the control. */
export const Default: StoryObj<typeof Labelled> = { render: () => <Labelled label="Search"><Input type="search" /></Labelled> }
