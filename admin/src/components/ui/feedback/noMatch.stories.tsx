import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Link } from '@tanstack/react-router'
import { inRouter } from '../../../../.storybook/inRouter'
import { NoMatch } from './noMatch'

const meta: Meta<typeof NoMatch> = { title: 'Feedback/NoMatch', component: NoMatch, decorators: [inRouter] }
export default meta

export const Default: StoryObj<typeof NoMatch> = { args: { noun: 'tactic', showAll: <Link to="/tactics" className="self-start link">Show all</Link> } }
