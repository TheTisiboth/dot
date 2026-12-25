import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Card } from './card'
import { Folder, folderTab } from './folder'

const meta: Meta<typeof Folder> = { title: 'Design system/Folder', component: Folder }
export default meta

const linkProps = (open: boolean) => {
  const { className, 'aria-current': current } = folderTab(open)
  return { className, 'aria-current': current }
}

export const Default: StoryObj<typeof Folder> = {
  render: () => (
    <Card className="max-w-lg">
      <Folder
        title="Winter and summer"
        hint="Each season has its own place."
        label="Season"
        tabs={(
          <>
            <a href="#winter" {...linkProps(true)}>Winter</a>
            <a href="#summer" {...linkProps(false)}>Summer</a>
          </>
        )}
      >
        <p>Beach Courts</p>
      </Folder>
    </Card>
  )
}
