import { revalidateLogic } from '@tanstack/react-form'
import { keepPreviousData, useMutation, useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { type z } from 'zod'
import { extraTrainingSchema } from '#contract'
import { DataTable, columnsOf, tableSearchSchema } from '@/components/ui/dataTable'
import { useAppForm } from '@/components/ui/form'
import { playersText } from '@/features/trainings/playersIn'
import { ActionIcon } from '@/components/ui/actionIcon'
import { Refusal } from '@/components/ui/refusal'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Confirm } from '@/components/ui/confirm'
import { DatePicker } from '@/components/ui/datePicker'
import { Labelled } from '@/components/ui/labelled'
import { Page } from '@/components/ui/page'
import { Panel, PanelButtons } from '@/components/ui/panel'
import { Pill } from '@/components/ui/pill'
import { TRAINING_STATE_LABELS } from '@/features/trainings/labels'
import { formatDateTime } from '@/lib/format'
import { type ApiOutputs, useOrpc } from '@/lib/orpc'

export const Route = createFileRoute('/trainings')({
  validateSearch: tableSearchSchema,
  loader: ({ context: { orpc, queryClient } }) => queryClient.ensureQueryData(orpc.trainings.queryOptions()),
  component: Trainings
})

type Training = ApiOutputs['trainings'][number]
type Action = 'cancel' | 'move' | 'undo'

const STATE_TONES = { extra: 'success', moved: 'warning', cancelled: 'danger' } as const satisfies Record<Exclude<Training['state'], 'regular'>, string>

const ANNOUNCE = 'Announce now'
const LABELS = { cancel: 'Cancel the training', move: 'Change the training', undo: 'Undo the change' }
const QUESTIONS = { cancel: 'Cancel this training?', move: 'Change this training?', undo: 'Put this training back as scheduled?' }
/** What the team hears of the change, by whether the bot announced the training already. */
const ANNOUNCED = 'Already announced: the bot tells the team in a reply to the announcement.'
const UNANNOUNCED = { cancel: 'Not announced yet: the bot will not announce it.', move: 'Not announced yet: its announcement will show the change.', undo: 'Not announced yet: it will be announced as scheduled.' }

/** A move's fields, blank for what does not change; a cancel's reason, none when left out. */
interface Fields { title: string | undefined; time: string; place: string; link: string | undefined; reason: string | undefined }

const BLANK: Fields = { title: undefined, time: '', place: '', link: undefined, reason: undefined }

function Change({ training, action, onDone }: { training: Training; action: Action; onDone: () => void }) {
  const orpc = useOrpc()
  const { scheduledAt } = training
  const change = useMutation({
    mutationFn: async ({ title, time, place, link, reason }: Fields) => {
      if (action === 'cancel') return await orpc.cancelTraining.call({ scheduledAt, reason })
      if (action === 'undo') return await orpc.undoOverride.call({ scheduledAt })
      const name = place.trim()
      // A link alone is sent too, for the API to ask for the place's name
      return await orpc.moveTraining.call({ scheduledAt, title: title?.trim() || undefined, time: time || undefined, location: name || link ? { name, url: link } : undefined })
    },
    onSuccess: ({ teamTold }) => { if (teamTold !== 'failed') onDone() }
  })
  const form = useAppForm({ defaultValues: BLANK, onSubmit: async ({ value }) => { await change.mutateAsync(value) } })
  if (change.data?.teamTold === 'failed') {
    return (
      <Panel label={LABELS[action]}>
        <Alert className="w-full">Saved, but the bot could not tell the team: write to them in the team chat.</Alert>
        <Button variant="outline" size="sm" onClick={onDone}>Close</Button>
      </Panel>
    )
  }
  return (
    <form.AppForm>
      <Panel label={LABELS[action]}>
        <form.Form className="contents">
          <p className="w-full font-medium">{`${QUESTIONS[action]} ${formatDateTime(scheduledAt)}. ${training.announced ? ANNOUNCED : UNANNOUNCED[action]}`}</p>
          {action === 'cancel' && <form.AppField name="reason">{field => <field.TextField label="Reason, told to the team" optional />}</form.AppField>}
          {action === 'move' && (
            <>
              <form.AppField name="title">{field => <field.TextField label="Title, if it is not a usual training" placeholder="Testspiel vs Disc Devils" optional />}</form.AppField>
              <form.AppField name="time">{field => <field.TextField label="New start time, same day" type="time" />}</form.AppField>
              <form.AppField name="place">{field => <field.TextField label="New place" placeholder="Name of the place" />}</form.AppField>
              <form.AppField name="link">{field => <field.TextField label="Map link of the new place" type="url" optional />}</form.AppField>
              <p className="w-full text-muted-foreground">Leave blank what doesn't change.</p>
            </>
          )}
          <PanelButtons>
            <Button type="submit" size="sm" disabled={change.isPending}>{LABELS[action]}</Button>
            <Button variant="outline" size="sm" onClick={onDone}>Back</Button>
          </PanelButtons>
          <Refusal error={change.error} className="w-full" />
        </form.Form>
      </Panel>
    </form.AppForm>
  )
}

const POSTS = { announcement: 'Announcement', keyRequest: 'Key request', trainerRequest: 'Trainer request' }
type Posts = ApiOutputs['announceTraining']

const postText = (post: Posts[keyof Posts]) => post.status === 'skipped' ? `not sent (${post.reason})` : post.status

function Announce({ training: { scheduledAt, startsAt }, onDone }: { training: Training; onDone: () => void }) {
  const orpc = useOrpc()
  const announce = useMutation(orpc.announceTraining.mutationOptions())
  const posts = announce.data
  if (posts) {
    const names = Object.keys(POSTS) as (keyof Posts)[]
    return (
      <Panel label={ANNOUNCE}>
        <ul className="w-full">{names.map(name => <li key={name}>{`${POSTS[name]}: ${postText(posts[name])}`}</li>)}</ul>
        {names.some(name => posts[name].status === 'failed') && (
          <Alert className="w-full">
            {posts.announcement.status === 'failed' ? 'The team was not told: try Announce now again.' : 'The bot will not send the failed one again: write it in the chat yourself.'}
          </Alert>
        )}
        <Button variant="outline" size="sm" onClick={onDone}>Close</Button>
      </Panel>
    )
  }
  return <Confirm label={ANNOUNCE} question={`Announce this training now? ${formatDateTime(startsAt)}. The bot posts right away, to the team and the trainers, what it usually posts the day before.`} pending={announce.isPending} error={announce.error} onConfirm={() => { announce.mutate({ scheduledAt }) }} onBack={onDone} />
}

const extraTrainingFields = extraTrainingSchema.omit({ date: true })

/** The fields of a training on `date`, from the `usual` time and place of its season once known. */
function ExtraTraining({ date, usual, onDone }: { date: string; usual: ApiOutputs['usualTraining'] | undefined; onDone: () => void }) {
  const orpc = useOrpc()
  const add = useMutation(orpc.addTraining.mutationOptions({ onSuccess: onDone }))
  const draft: z.input<typeof extraTrainingFields> = { time: usual?.time ?? '', location: { name: usual?.location.name ?? '', url: usual?.location.url } }
  const form = useAppForm({
    defaultValues: draft,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: extraTrainingFields },
    onSubmit: async ({ value }) => { await add.mutateAsync({ date, ...value }) }
  })
  return (
    <form.AppForm>
      <form.Form className="contents">
        {usual && (
          <>
            <form.AppField name="time">{field => <field.TextField label="Start time" type="time" />}</form.AppField>
            <form.AppField name="location.name">{field => <field.TextField label="Place" />}</form.AppField>
            <form.AppField name="location.url">{field => <field.TextField label="Map link" type="url" optional />}</form.AppField>
          </>
        )}
        <p className="w-full text-muted-foreground">The bot announces it 24h before. If it starts sooner than that, use "Announce now" in the list.</p>
        <PanelButtons>
          <Button type="submit" size="sm" disabled={!usual || add.isPending}>Add the training</Button>
          <Button variant="outline" size="sm" onClick={onDone}>Back</Button>
        </PanelButtons>
        <Refusal error={add.error} className="w-full" />
      </form.Form>
    </form.AppForm>
  )
}

function AddTraining({ onDone }: { onDone: () => void }) {
  const orpc = useOrpc()
  const [date, setDate] = useState('')
  const { data: usual, error } = useQuery(orpc.usualTraining.queryOptions({ input: { date }, enabled: date !== '', placeholderData: keepPreviousData }))
  return (
    <Panel label="Add a training">
      <p className="w-full font-medium">Add a training on a day without one. The weekly trainings stay as they are.</p>
      <Labelled label="Date">
        <DatePicker value={date} onPick={setDate} />
      </Labelled>
      {/* Another season's usual time and place replace the fields; within one, what was typed stays */}
      <ExtraTraining key={JSON.stringify(usual)} date={date} usual={usual} onDone={onDone} />
      <Refusal error={error} className="w-full" />
    </Panel>
  )
}

function Announced({ announced }: { announced: Training['announced'] }) {
  if (!announced) return null
  const count = announced.count === undefined ? 'Posted' : playersText(announced.count, announced.threshold)
  return announced.link ? <a className="link" href={announced.link}>{count}</a> : count
}

const ACTIONS: Record<Training['state'], Action[]> = { regular: ['cancel', 'move'], extra: ['cancel', 'move'], moved: ['cancel', 'move', 'undo'], cancelled: ['undo'] }
const column = columnsOf<Training>()

function Trainings() {
  const orpc = useOrpc()
  const { data: trainings } = useSuspenseQuery(orpc.trainings.queryOptions())
  const [open, setOpen] = useState<{ at: number; action: Action | 'announce' }>()
  const [adding, setAdding] = useState(false)
  const columns = column.columns([
    column.accessor('startsAt', { header: 'When', sortFn: 'datetime', cell: ({ row }) => formatDateTime(row.original.startsAt) }),
    column.accessor(({ location }) => location.name, { id: 'place', header: 'Place', sortFn: 'text' }),
    column.accessor(({ state }) => TRAINING_STATE_LABELS[state], {
      id: 'status',
      header: 'Status',
      sortFn: 'text',
      cell: ({ row: { original: { state, changedBy, cancelReason, title } } }) => (
        <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5">
          {/* As most are: only the others stand out */}
          {state === 'regular' ? <span className="text-muted-foreground">{TRAINING_STATE_LABELS[state]}</span> : <Pill tone={STATE_TONES[state]}>{TRAINING_STATE_LABELS[state]}</Pill>}
          {title && (
            <span className="text-xs">
              <span className="text-muted-foreground">Instead:</span>
              {' '}
              {title}
            </span>
          )}
          {cancelReason && (
            <span className="text-xs">
              <span className="text-muted-foreground">Reason:</span>
              {' '}
              {cancelReason}
            </span>
          )}
          {changedBy && <span className="text-xs text-muted-foreground">{`by ${changedBy}`}</span>}
        </span>
      )
    }),
    column.display({ id: 'announcement', header: 'Announcement', cell: ({ row }) => <Announced announced={row.original.announced} /> }),
    column.display({
      id: 'actions',
      header: 'Actions',
      cell: ({ row: { original: { state, scheduledAt, announceable } } }) => (
        <span className="flex flex-wrap gap-2">
          {[...(announceable ? ['announce' as const] : []), ...ACTIONS[state]].map(action => (
            <Button key={action} variant="outline" size="icon" onClick={() => { setOpen({ at: scheduledAt.getTime(), action }) }}><ActionIcon action={action} /></Button>
          ))}
        </span>
      )
    })
  ])
  return (
    <Page
      title="Trainings"
      actions={(
        <Button size="sm" aria-expanded={adding} onClick={() => { setAdding(!adding) }}>
          <Plus aria-hidden className="size-4" />
          Add a training
        </Button>
      )}
    >
      {adding && <AddTraining onDone={() => { setAdding(false) }} />}
      <DataTable
        columns={columns}
        data={trainings}
        rowId={({ scheduledAt }) => scheduledAt.toISOString()}
        noun="trainings"
        detail={training => open?.at === training.scheduledAt.getTime() && (
          open.action === 'announce'
            ? <Announce training={training} onDone={() => { setOpen(undefined) }} />
            : <Change key={open.action} training={training} action={open.action} onDone={() => { setOpen(undefined) }} />
        )}
      />
    </Page>
  )
}
