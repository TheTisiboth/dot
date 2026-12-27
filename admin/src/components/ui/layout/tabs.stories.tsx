import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Link, useSearch } from '@tanstack/react-router'
import { inRouterAt } from '../../../../.storybook/inRouter'
import { Card } from './card'
import { Tabs, tab } from './tabs'

const meta: Meta<typeof Tabs> = { title: 'Layout/Tabs', component: Tabs, decorators: [inRouterAt('/stats')] }
export default meta

function Stats() {
  const { tab: shown = 'attendance' } = useSearch({ strict: false })
  return (
    <div className="flex flex-col gap-4">
      <Tabs label="Statistics">
        <Link to="/stats" search={{ tab: 'attendance' }} {...tab(shown === 'attendance')}>Attendance</Link>
        <Link to="/stats" search={{ tab: 'quiz' }} {...tab(shown === 'quiz')}>Quiz</Link>
      </Tabs>
      <Card>{shown === 'quiz' ? '12 people voted in the last quiz.' : '9 players came to the last training.'}</Card>
    </div>
  )
}

export const Default: StoryObj<typeof Tabs> = { render: () => <Stats /> }
