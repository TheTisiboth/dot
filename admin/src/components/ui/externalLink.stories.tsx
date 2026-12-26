import { type Meta, type StoryObj } from '@storybook/react-vite'
import { ExternalLink } from './externalLink'

const meta: Meta<typeof ExternalLink> = { title: 'Design system/ExternalLink', component: ExternalLink }
export default meta

export const Default: StoryObj<typeof ExternalLink> = { args: { href: 'https://wfdf.sport', children: 'The rules' } }
