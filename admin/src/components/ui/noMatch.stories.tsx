import { type Meta, type StoryObj } from '@storybook/react-vite'
import { NoMatch } from './noMatch'

const meta: Meta<typeof NoMatch> = { title: 'Design system/NoMatch', component: NoMatch }
export default meta

export const Default: StoryObj<typeof NoMatch> = { args: { noun: 'tactic', showAll: <a href="#all" className="self-start link">Show all</a> } }
