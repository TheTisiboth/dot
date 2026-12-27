import { type Meta, type StoryObj } from '@storybook/react-vite'
import { onPaper } from '../../../../.storybook/onPaper'
import { Place } from './place'

const meta: Meta<typeof Place> = { title: 'Display/Place', component: Place, decorators: [onPaper], args: { name: 'Tempelhofer Feld' } }
export default meta

export const WithMap: StoryObj<typeof Place> = { args: { url: 'https://www.openstreetmap.org' } }

export const NameAlone: StoryObj<typeof Place> = {}
