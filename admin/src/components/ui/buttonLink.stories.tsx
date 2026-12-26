import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Globe, Pencil } from 'lucide-react'
import { inRouter } from '../../../.storybook/inRouter'
import { ButtonAnchor, ButtonLink } from './buttonLink'

const meta: Meta = { title: 'Design system/ButtonLink', decorators: [inRouter] }
export default meta

export const ToAPage: StoryObj = { render: () => <ButtonLink to="/quiz" variant="outline" size="sm" icon={Pencil}>Edit</ButtonLink> }

export const ToAnotherSite: StoryObj = { render: () => <ButtonAnchor href="https://wfdf.sport" target="_blank" rel="noreferrer" variant="outline" size="sm" icon={Globe}>Website</ButtonAnchor> }
