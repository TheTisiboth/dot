import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Carousel } from './carousel'

const meta: Meta<typeof Carousel> = { title: 'Design system/Carousel', component: Carousel }
export default meta

const numbered = (count: number) => Array.from({ length: count }, (_, index) => <li key={index} className="grid h-20 place-items-center rounded-md border border-border bg-card">{index + 1}</li>)

export const Default: StoryObj<typeof Carousel> = { args: { label: 'Numbers', children: numbered(10) } }

/** All in sight: no arrows. */
export const Few: StoryObj<typeof Carousel> = { args: { label: 'Numbers', children: numbered(3) } }
