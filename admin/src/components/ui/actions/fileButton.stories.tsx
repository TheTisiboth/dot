import { type Meta, type StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { onPaper } from '../../../../.storybook/onPaper'
import { FileButton } from './fileButton'

const meta: Meta<typeof FileButton> = { title: 'Actions/FileButton', component: FileButton, decorators: [onPaper] }
export default meta

function Picking() {
  const [names, setNames] = useState<string[]>([])
  return (
    <div className="flex flex-col gap-3">
      <FileButton accept={['image/png', 'image/jpeg']} multiple onPick={files => { setNames(files.map(({ name }) => name)) }}>Pick pictures</FileButton>
      {names.length > 0 && <p role="status">{names.join(', ')}</p>}
    </div>
  )
}

export const Default: StoryObj<typeof FileButton> = { render: () => <Picking /> }

/** While what was picked is on its way. */
export const Disabled: StoryObj<typeof FileButton> = { args: { children: 'Uploading…', accept: ['image/png'], disabled: true, onPick: () => {} } }
