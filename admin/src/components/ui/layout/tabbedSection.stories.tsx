import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Link, useSearch } from '@tanstack/react-router'
import { inRouterAt } from '../../../../.storybook/inRouter'
import { Card } from './card'
import { TabbedSection, sectionTab } from './tabbedSection'

const meta: Meta<typeof TabbedSection> = { title: 'Layout/TabbedSection', component: TabbedSection, decorators: [inRouterAt('/settings')] }
export default meta

function Seasons() {
  const { season = 'winter' } = useSearch({ strict: false })
  return (
    <Card className="max-w-lg">
      <TabbedSection
        title="Winter and summer"
        hint="Each season has its own place."
        label="Season"
        tabs={(
          <>
            <Link to="/settings" search={{ season: 'winter' }} {...sectionTab(season === 'winter')}>Winter</Link>
            <Link to="/settings" search={{ season: 'summer' }} {...sectionTab(season === 'summer')}>Summer</Link>
          </>
        )}
      >
        <p>{season === 'winter' ? 'Beach Courts' : 'Tempelhofer Feld'}</p>
      </TabbedSection>
    </Card>
  )
}

export const Default: StoryObj<typeof TabbedSection> = { render: () => <Seasons /> }
