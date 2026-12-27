import { useMutation } from '@tanstack/react-query'
import { Alert } from '@/components/ui/feedback/alert'
import { Button } from '@/components/ui/actions/button'
import { useAppForm, withForm } from '@/components/ui/forms/form'
import { Panel } from '@/components/ui/layout/panel'
import { formatDateTime } from '@/lib/format'
import { useOrpc } from '@/lib/orpc'
import { type Training, type TrainingChange } from './training'

const LABELS = { cancel: 'Cancel the training', move: 'Change the training', undo: 'Undo the change' }
const QUESTIONS = { cancel: 'Cancel this training?', move: 'Change this training?', undo: 'Put this training back as scheduled?' }
/** What the team hears of the change, by whether the bot announced the training already. */
const ANNOUNCED = 'Already announced: the bot tells the team in a reply to the announcement.'
const UNANNOUNCED = { cancel: 'Not announced yet: the bot will not announce it.', move: 'Not announced yet: its announcement will show the change.', undo: 'Not announced yet: it will be announced as scheduled.' }

/** A move's fields, blank for what does not change; a cancel's reason, none when left out. */
interface Fields { title: string | undefined; time: string; place: string; link: string | undefined; reason: string | undefined }

const BLANK: Fields = { title: undefined, time: '', place: '', link: undefined, reason: undefined }

/** What a move sends: only what was filled in. */
const moveOf = ({ title, time, place, link }: Fields) => {
  const name = place.trim()
  // A link alone is sent too, for the API to ask for the place's name
  return { title: title?.trim() || undefined, time: time || undefined, location: name || link ? { name, url: link } : undefined }
}

function useChange({ scheduledAt }: Training, change: TrainingChange, onDone: () => void) {
  const orpc = useOrpc()
  const save = (fields: Fields) => {
    switch (change) {
      case 'cancel': return orpc.cancelTraining.call({ scheduledAt, reason: fields.reason })
      case 'move': return orpc.moveTraining.call({ scheduledAt, ...moveOf(fields) })
      case 'undo': return orpc.undoOverride.call({ scheduledAt })
    }
  }
  return useMutation({ mutationFn: save, onSuccess: ({ teamTold }) => { if (teamTold !== 'failed') onDone() } })
}

const MoveFields = withForm({
  defaultValues: BLANK,
  render: function MoveFields({ form }) {
    return (
      <>
        <form.AppField name="title">{field => <field.TextField label="Title, if it is not a usual training" placeholder="Testspiel vs Disc Devils" optional />}</form.AppField>
        <form.AppField name="time">{field => <field.TimeField label="New start time, same day" />}</form.AppField>
        <form.AppField name="place">{field => <field.TextField label="New place" placeholder="Name of the place" />}</form.AppField>
        <form.AppField name="link">{field => <field.TextField label="Map link of the new place" type="url" optional />}</form.AppField>
        <p className="w-full text-muted-foreground">Leave blank what doesn't change.</p>
      </>
    )
  }
})

/** Cancels or moves a training, or puts it back as scheduled. */
export function ChangeTraining({ training, change, onDone }: { training: Training; change: TrainingChange; onDone: () => void }) {
  const save = useChange(training, change, onDone)
  const form = useAppForm({ defaultValues: BLANK, onSubmit: async ({ value }) => { await save.mutateAsync(value) } })
  if (save.data?.teamTold === 'failed') {
    return (
      <Panel label={LABELS[change]}>
        <Alert className="w-full">Saved, but the bot could not tell the team: write to them in the team chat.</Alert>
        <Button variant="outline" size="sm" onClick={onDone}>Close</Button>
      </Panel>
    )
  }
  return (
    <form.AppForm>
      <Panel label={LABELS[change]}>
        <form.PanelForm action={LABELS[change]} pending={save.isPending} error={save.error} onBack={onDone}>
          <p className="w-full font-medium">{`${QUESTIONS[change]} ${formatDateTime(training.scheduledAt)}. ${training.announced ? ANNOUNCED : UNANNOUNCED[change]}`}</p>
          {change === 'cancel' && <form.AppField name="reason">{field => <field.TextField label="Reason, told to the team" optional />}</form.AppField>}
          {change === 'move' && <MoveFields form={form} />}
        </form.PanelForm>
      </Panel>
    </form.AppForm>
  )
}
