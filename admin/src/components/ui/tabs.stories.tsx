import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Tabs, tab } from './tabs'

const meta: Meta<typeof Tabs> = { title: 'Design system/Tabs', component: Tabs }
export default meta

const linkProps = (open: boolean) => {
  const { className, 'aria-current': current } = tab(open)
  return { className, 'aria-current': current }
}

export const Default: StoryObj<typeof Tabs> = {
  render: () => (
    <Tabs label="Season">
      <a href="#winter" {...linkProps(true)}>Winter</a>
      <a href="#summer" {...linkProps(false)}>Summer</a>
    </Tabs>
  )
}
