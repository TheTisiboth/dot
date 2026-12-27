import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Link } from '@tanstack/react-router'
import { inRouter } from '../../../../.storybook/inRouter'
import { SavedNotSent } from './savedNotSent'

const meta: Meta<typeof SavedNotSent> = { title: 'Feedback/SavedNotSent', component: SavedNotSent, decorators: [inRouter] }
export default meta

export const Default: StoryObj<typeof SavedNotSent> = { args: { children: 'tell the team: write to them in the team chat.', link: <Link to="/tournaments" className="link">Open the tournaments</Link> } }
