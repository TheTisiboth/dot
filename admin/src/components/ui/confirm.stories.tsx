import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Confirm } from './confirm'

const meta: Meta<typeof Confirm> = {
  title: 'Design system/Confirm',
  component: Confirm,
  args: { label: 'Archive', question: 'Archive this question? The quiz will no longer pick it.', pending: false, error: null, onConfirm: () => undefined, onBack: () => undefined }
}
export default meta

export const Default: StoryObj<typeof Confirm> = {}

/** No way back: in red. */
export const Danger: StoryObj<typeof Confirm> = { args: { label: 'Delete', question: 'Delete it for good?', danger: true } }

export const Refused: StoryObj<typeof Confirm> = { args: { error: new Error('Someone else changed it') } }
