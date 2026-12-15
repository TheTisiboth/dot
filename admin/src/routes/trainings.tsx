import { keepPreviousData, useMutation, useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { Fragment, useState } from 'react'
import { DataTable, columnsOf, tableSearch } from '@/components/dataTable'
import { playersText } from '@/components/playersIn'
import { ActionIcon } from '@/components/ui/actionIcon'
import { Button } from '@/components/ui/button'
import { INPUT, Labelled } from '@/components/ui/labelled'
import { errorText } from '@/errors'
import { TRAINING_STATE_LABELS, formatDateTime } from '@/format'
import { type ApiOutputs } from '@/orpc'

export const Route = createFileRoute('/trainings')({
  validateSearch: tableSearch,
  loader: ({ context: { orpc, queryClient } }) => queryClient.ensureQueryData(orpc.trainings.queryOptions()),
  component: Trainings
})

type Training = ApiOutputs['trainings'][number]
type Action = 'cancel' | 'move' | 'undo'

const QUESTIONS = { cancel: 'Cancel this training?', move: 'Change the time or place of this training?', undo: 'Put this training back to the schedule?' }

const optional = (value: FormDataEntryValue | null) => typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined

function Change({ training, action, onDone }: { training: Training; action: Action; onDone: () => void }) {
  const { orpc } = Route.useRouteContext()
  const { scheduledAt } = training
  const change = useMutation({
    mutationFn: async (form: FormData) => {
      if (action === 'cancel') return await orpc.cancelTraining.call({ scheduledAt })
      if (action === 'undo') return await orpc.undoOverride.call({ scheduledAt })
      const name = optional(form.get('place'))
      const url = optional(form.get('link'))
      // A link alone is sent too, for the API to ask for the place's name
      return await orpc.moveTraining.call({ scheduledAt, time: optional(form.get('time')), location: name === undefined && url === undefined ? undefined : { name: name ?? '', url } })
    },
    onSuccess: ({ teamTold }) => { if (teamTold !== 'failed') onDone() }
  })
  if (change.data?.teamTold === 'failed') {
    return (
      <div className="flex flex-col items-start gap-2 rounded-md bg-muted p-3 text-sm">
        <p role="alert" className="text-red-700">Saved, but the bot could not tell the team: write to them in the team chat.</p>
        <Button variant="ghost" size="sm" onClick={onDone}>Close</Button>
      </div>
    )
  }
  return (
    <form
      onSubmit={event => {
        event.preventDefault()
        change.mutate(new FormData(event.currentTarget))
      }}
      className="flex contain-inline-size flex-wrap items-end gap-2 rounded-md bg-muted p-3 text-sm"
    >
      <p className="w-full font-medium">{`${QUESTIONS[action]} ${formatDateTime(scheduledAt)}. If the announcement is already out, the bot tells the team.`}</p>
      {action === 'move' && (
        <>
          <Labelled label="New start time, same day">
            <input name="time" type="time" className={INPUT} />
          </Labelled>
          <Labelled label="New place">
            <input name="place" className={INPUT} />
          </Labelled>
          <Labelled label="Map link of the new place (optional)">
            <input name="link" type="url" className={INPUT} />
          </Labelled>
          <p className="w-full text-muted-foreground">Leave blank what doesn't change.</p>
        </>
      )}
      <Button type="submit" size="sm" disabled={change.isPending}>Confirm</Button>
      <Button variant="ghost" size="sm" onClick={onDone}>Back</Button>
      {change.error && <p role="alert" className="w-full text-red-700">{errorText(change.error)}</p>}
    </form>
  )
}

const POSTS = { announcement: 'Announcement', keyRequest: 'Key request', trainerRequest: 'Trainer request' }
type Posts = ApiOutputs['announceTraining']

const postText = (post: Posts[keyof Posts]) => post.status === 'skipped' ? `not sent (${post.reason})` : post.status

function Announce({ training: { scheduledAt, startsAt }, onDone }: { training: Training; onDone: () => void }) {
  const { orpc } = Route.useRouteContext()
  const announce = useMutation(orpc.announceTraining.mutationOptions())
  const posts = announce.data
  if (posts) {
    const names = Object.keys(POSTS) as (keyof Posts)[]
    return (
      <div className="flex flex-col items-start gap-2 rounded-md bg-muted p-3 text-sm">
        <ul>{names.map(name => <li key={name}>{`${POSTS[name]}: ${postText(posts[name])}`}</li>)}</ul>
        {names.some(name => posts[name].status === 'failed') && (
          <p role="alert" className="text-red-700">
            {posts.announcement.status === 'failed' ? 'The team was not told: try Announce again.' : 'The bot will not send the failed one again: write it in the chat yourself.'}
          </p>
        )}
        <Button variant="ghost" size="sm" onClick={onDone}>Close</Button>
      </div>
    )
  }
  return (
    <div className="flex contain-inline-size flex-wrap items-end gap-2 rounded-md bg-muted p-3 text-sm">
      <p className="w-full font-medium">{`Announce this training now? ${formatDateTime(startsAt)}. The team and the trainers get now what the bot sends the day before.`}</p>
      <Button size="sm" disabled={announce.isPending} onClick={() => { announce.mutate({ scheduledAt }) }}>{announce.isPending ? 'Sending…' : 'Confirm'}</Button>
      <Button variant="ghost" size="sm" onClick={onDone}>Back</Button>
      {announce.error && <p role="alert" className="w-full text-red-700">{errorText(announce.error)}</p>}
    </div>
  )
}

function AddTraining({ onDone }: { onDone: () => void }) {
  const { orpc } = Route.useRouteContext()
  const [date, setDate] = useState('')
  const { data: usual, error } = useQuery(orpc.usualTraining.queryOptions({ input: { date }, enabled: date !== '', placeholderData: keepPreviousData }))
  const add = useMutation({
    mutationFn: async (form: FormData) =>
      await orpc.addTraining.call({ date, time: optional(form.get('time')) ?? '', location: { name: optional(form.get('place')) ?? '', url: optional(form.get('link')) } }),
    onSuccess: onDone
  })
  const failure = add.error ?? error
  return (
    <form
      onSubmit={event => {
        event.preventDefault()
        add.mutate(new FormData(event.currentTarget))
      }}
      className="flex contain-inline-size flex-wrap items-end gap-2 rounded-md bg-muted p-3 text-sm"
    >
      <p className="w-full font-medium">Add a training on a day without one. The weekly trainings stay as they are.</p>
      <Labelled label="Date">
        <input type="date" required value={date} onChange={event => { setDate(event.target.value) }} className={INPUT} />
      </Labelled>
      {usual && (
        // Another season's usual time and place replace the fields; within one, what was typed stays
        <Fragment key={JSON.stringify(usual)}>
          <Labelled label="Start time">
            <input name="time" type="time" required defaultValue={usual.time} className={INPUT} />
          </Labelled>
          <Labelled label="Place">
            <input name="place" required defaultValue={usual.location.name} className={INPUT} />
          </Labelled>
          <Labelled label="Map link (optional)">
            <input name="link" type="url" defaultValue={usual.location.url} className={INPUT} />
          </Labelled>
        </Fragment>
      )}
      <p className="w-full text-muted-foreground">The bot announces it 24h before. If it starts sooner than that, use "Announce now" in the list.</p>
      <Button type="submit" size="sm" disabled={!usual || add.isPending}>Add</Button>
      <Button variant="ghost" size="sm" onClick={onDone}>Back</Button>
      {failure && <p role="alert" className="w-full text-red-700">{errorText(failure)}</p>}
    </form>
  )
}

function Announced({ announced }: { announced: Training['announced'] }) {
  if (!announced) return null
  const count = announced.count === undefined ? 'Posted' : playersText(announced.count, announced.threshold)
  return announced.link ? <a className="underline" href={announced.link}>{count}</a> : count
}

const ACTIONS: Record<Training['state'], Action[]> = { regular: ['cancel', 'move'], extra: ['cancel', 'move'], moved: ['cancel', 'move', 'undo'], cancelled: ['undo'] }
const column = columnsOf<Training>()

function Trainings() {
  const { orpc } = Route.useRouteContext()
  const { data: trainings } = useSuspenseQuery(orpc.trainings.queryOptions())
  const [open, setOpen] = useState<{ at: number; action: Action | 'announce' }>()
  const [adding, setAdding] = useState(false)
  const columns = column.columns([
    column.accessor('startsAt', { header: 'When', sortFn: 'datetime', cell: ({ row }) => formatDateTime(row.original.startsAt) }),
    column.accessor(({ location }) => location.name, { id: 'place', header: 'Place', sortFn: 'text' }),
    column.accessor(({ state }) => TRAINING_STATE_LABELS[state], { id: 'status', header: 'Status', sortFn: 'text' }),
    column.display({ id: 'announcement', header: 'Announcement', cell: ({ row }) => <Announced announced={row.original.announced} /> }),
    column.display({
      id: 'actions',
      header: 'Actions',
      cell: ({ row: { original: { state, scheduledAt, announceable } } }) => (
        <span className="whitespace-nowrap">
          {[...(announceable ? ['announce' as const] : []), ...ACTIONS[state]].map(action => (
            <Button key={action} variant="ghost" size="icon" onClick={() => { setOpen({ at: scheduledAt.getTime(), action }) }}>
              <ActionIcon action={action} />
            </Button>
          ))}
        </span>
      )
    })
  ])
  return (
    <div className="flex flex-col gap-3">
      {adding
        ? <AddTraining onDone={() => { setAdding(false) }} />
        : <Button size="sm" className="self-start" onClick={() => { setAdding(true) }}>Add a training</Button>}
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
    </div>
  )
}
