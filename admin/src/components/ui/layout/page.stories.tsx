import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Link } from '@tanstack/react-router'
import { Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { ButtonLink } from '@/components/ui/actions/buttonLink'
import { ExpandButton } from '@/components/ui/actions/expandButton'
import { Fact, Facts } from '@/components/ui/display/facts'
import { Pill } from '@/components/ui/display/pill'
import { Confirm } from '@/components/ui/feedback/confirm'
import { inRouter } from '../../../../.storybook/inRouter'
import { Card } from './card'
import { Page } from './page'

const meta: Meta<typeof Page> = { title: 'Layout/Page', component: Page, decorators: [inRouter] }
export default meta

function Tournament() {
  const [deleting, setDeleting] = useState(false)
  const close = () => { setDeleting(false) }
  return (
    <Page
      back={<Link to="/tournaments" className="self-start link">Back to the tournaments</Link>}
      title="Goose Cup"
      beside={<Pill tone="warning">Waiting list</Pill>}
      actions={(
        <>
          <ButtonLink to="/tournaments" variant="outline" size="sm" icon={Pencil}>Edit</ButtonLink>
          <ExpandButton variant="danger" icon={Trash2} open={deleting} setOpen={setDeleting}>Delete</ExpandButton>
        </>
      )}
    >
      {deleting && <Confirm danger label="Delete the tournament" question="Delete it for good, with the players' answers?" pending={false} error={null} onConfirm={close} onBack={close} />}
      <Card>
        <Facts className="sm:grid-cols-2">
          <Fact label="When">Sat 5 – Sun 6 June 2027</Fact>
          <Fact label="Where">Göttingen</Fact>
        </Facts>
      </Card>
    </Page>
  )
}

/** A page opened from a list: the way back, its status, its actions, one of which opens in place. */
export const Default: StoryObj<typeof Page> = { render: () => <Tournament /> }
