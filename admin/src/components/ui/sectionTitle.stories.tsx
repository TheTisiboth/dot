import { type Meta, type StoryObj } from '@storybook/react-vite'
import { SectionTitle } from './sectionTitle'

const meta: Meta<typeof SectionTitle> = { title: 'Design system/SectionTitle', component: SectionTitle }
export default meta

export const Default: StoryObj<typeof SectionTitle> = { args: { children: 'October 2026' } }
