import { type Meta, type StoryObj } from '@storybook/react-vite'
import { FileButton } from './fileButton'

const meta: Meta<typeof FileButton> = { title: 'Design system/FileButton', component: FileButton }
export default meta

export const Default: StoryObj<typeof FileButton> = { args: { children: 'Pick a picture', accept: ['image/png'], onPick: () => {} } }

/** While what was picked is on its way. */
export const Disabled: StoryObj<typeof FileButton> = { args: { children: 'Uploading…', accept: ['image/png'], disabled: true, onPick: () => {} } }
