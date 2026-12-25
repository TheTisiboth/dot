import { type Meta, type StoryObj } from '@storybook/react-vite'
import { inRouter } from '../../../.storybook/inRouter'
import { BackLink } from './backLink'

const meta: Meta<typeof BackLink> = { title: 'Design system/BackLink', component: BackLink, decorators: [inRouter] }
export default meta

export const Default: StoryObj<typeof BackLink> = { args: { to: '/tournaments' } }
