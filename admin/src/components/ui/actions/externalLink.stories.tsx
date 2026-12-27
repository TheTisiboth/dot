import { type Meta, type StoryObj } from '@storybook/react-vite'
import { onPaper } from '../../../../.storybook/onPaper'
import { ExternalLink } from './externalLink'

const meta: Meta<typeof ExternalLink> = { title: 'Actions/ExternalLink', component: ExternalLink, decorators: [onPaper] }
export default meta

export const Default: StoryObj<typeof ExternalLink> = { args: { href: 'https://wfdf.sport', children: 'The rules' } }
