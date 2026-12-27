import { type Meta, type StoryObj } from '@storybook/react-vite'
import { onPaper } from '../../../../.storybook/onPaper'
import { Hint } from './hint'
import { Input } from './input'
import { Labelled } from './labelled'

const meta: Meta<typeof Hint> = { title: 'Forms/Hint', component: Hint, decorators: [onPaper] }
export default meta

/** Under the field it helps to fill. */
export const Default: StoryObj<typeof Hint> = { render: () => (
  <Labelled label="Name">
    <Input defaultValue="Goose Cup" />
    <Hint>As on its website</Hint>
  </Labelled>
) }
