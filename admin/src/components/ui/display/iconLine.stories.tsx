import { type Meta, type StoryObj } from '@storybook/react-vite'
import { MapPin } from 'lucide-react'
import { Card } from '@/components/ui/layout/card'
import { IconLine } from './iconLine'

const meta: Meta<typeof IconLine> = { title: 'Display/IconLine', component: IconLine }
export default meta

/** On two lines, the icon stays on the first. */
export const Default: StoryObj<typeof IconLine> = {
  render: () => <Card className="max-w-60 text-sm"><IconLine icon={MapPin}>Tempelhofer Feld, by the entrance on Oderstraße</IconLine></Card>
}
