import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Place } from './place'

const meta: Meta<typeof Place> = { title: 'Design system/Place', component: Place, args: { name: 'Tempelhofer Feld' } }
export default meta

export const WithMap: StoryObj<typeof Place> = { args: { url: 'https://www.openstreetmap.org' } }

export const NameAlone: StoryObj<typeof Place> = {}
