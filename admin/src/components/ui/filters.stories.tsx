import { type Meta, type StoryObj } from '@storybook/react-vite'
import { FilterSelect, Filters, SearchFilter } from './filters'

const meta: Meta<typeof Filters> = { title: 'Design system/Filters', component: Filters }
export default meta

export const Default: StoryObj<typeof Filters> = {
  render: () => (
    <Filters>
      <SearchFilter value="" onChange={() => undefined} />
      <FilterSelect label="Mode" value="" options={[['', 'Any'], ['indoor', 'Indoor']]} onPick={() => undefined} />
      <FilterSelect wide label="Our application" value="" options={[['', 'Any'], ['accepted', 'Accepted, waiting for our reply']]} onPick={() => undefined} />
    </Filters>
  )
}
