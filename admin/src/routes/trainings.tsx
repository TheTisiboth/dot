import { ORPCError } from '@orpc/client'
import { useMutation, useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { DataTable, columnsOf, tableSearch } from '@/components/dataTable'
import { playersText } from '@/components/playersIn'
import { ActionIcon } from '@/components/ui/actionIcon'
import { buttonVariants } from '@/components/ui/button'
import { formatDateTime } from '@/format'
import { type Orpc } from '@/orpc'

export const Route = createFileRoute('/trainings')({
  validateSearch: tableSearch,
  loader: ({ context: { orpc, queryClient } }) => queryClient.ensureQueryData(orpc.trainings.queryOptions()),
  component: Trainings
})

type Training = Awaited<ReturnType<Orpc['trainings']['call']>>[number]
type Action = 'cancel' | 'move' | 'undo'

const STATE_LABELS = { regular: 'As scheduled', moved: 'Time or place changed', cancelled: 'Cancelled' }
const QUESTIONS = { cancel: 'Cancel this training?', move: 'Change the time or place of this training?', undo: 'Put this training back to the schedule?' }
const INPUT = 'h-9 rounded-md border border-border px-2 text-sm'

/** What the server refused, in its words: each invalid field, or why nothing changed. */
const errorText = (error: Error): string => {
  const issues = error instanceof ORPCError ? (error.data as { issues?: { message: string }[] } | undefined)?.issues : undefined
  return issues?.map(({ message }) => message).join(', ') ?? error.message
}

const optional = (value: FormDataEntryValue | null) => typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined

function Change({ training, action, onDone }: { training: Training; action: Action; onDone: () => void }) {
  const { orpc, queryClient } = Route.useRouteContext()
  const { scheduledAt } = training
  const change = useMutation({
    mutationFn: async (form: FormData) => {
      if (action === 'cancel') return await orpc.cancelTraining.call({ scheduledAt })
      if (action === 'undo') return await orpc.undoOverride.call({ scheduledAt })
      const name = optional(form.get('place'))
      return await orpc.moveTraining.call({ scheduledAt, time: optional(form.get('time')), location: name === undefined ? undefined : { name, url: optional(form.get('link')) } })
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: orpc.key() })
      onDone()
    }
  })
  return (
    <form action={change.mutate} className="flex contain-inline-size flex-wrap items-end gap-2 rounded-md bg-muted p-3 text-sm">
      <p className="w-full font-medium">{`${QUESTIONS[action]} ${formatDateTime(scheduledAt)}. If the announcement is already out, the bot tells the team.`}</p>
      {action === 'move' && (
        <>
          <label className="flex flex-col gap-1">
            New start time, same day
            <input name="time" type="time" className={INPUT} />
          </label>
          <label className="flex flex-col gap-1">
            New place
            <input name="place" className={INPUT} />
          </label>
          <label className="flex flex-col gap-1">
            Map link of the new place (optional)
            <input name="link" type="url" className={INPUT} />
          </label>
          <p className="w-full text-muted-foreground">Leave blank what doesn't change.</p>
        </>
      )}
      <button type="submit" disabled={change.isPending} className={buttonVariants({ size: 'sm' })}>Confirm</button>
      <button type="button" onClick={onDone} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>Back</button>
      {change.error && <p role="alert" className="w-full text-red-700">{errorText(change.error)}</p>}
    </form>
  )
}

function Announced({ announced }: { announced: Training['announced'] }) {
  if (!announced) return null
  const count = announced.count === undefined ? 'Posted' : playersText(announced.count, announced.threshold)
  return announced.link ? <a className="underline" href={announced.link}>{count}</a> : count
}

const ACTIONS: Record<Training['state'], Action[]> = { regular: ['cancel', 'move'], moved: ['cancel', 'move', 'undo'], cancelled: ['undo'] }
const column = columnsOf<Training>()

function Trainings() {
  const { orpc } = Route.useRouteContext()
  const { data: trainings } = useSuspenseQuery(orpc.trainings.queryOptions())
  const [open, setOpen] = useState<{ at: number; action: Action }>()
  const columns = column.columns([
    column.accessor('startsAt', { header: 'When', sortFn: 'datetime', cell: ({ row }) => formatDateTime(row.original.startsAt) }),
    column.accessor(({ location }) => location.name, { id: 'place', header: 'Place', sortFn: 'text' }),
    column.accessor(({ state }) => STATE_LABELS[state], { id: 'status', header: 'Status', sortFn: 'text' }),
    column.display({ id: 'announcement', header: 'Announcement', cell: ({ row }) => <Announced announced={row.original.announced} /> }),
    column.display({
      id: 'actions',
      header: 'Actions',
      cell: ({ row: { original: { state, scheduledAt } } }) => (
        <span className="whitespace-nowrap">
          {ACTIONS[state].map(action => (
            <button key={action} type="button" onClick={() => { setOpen({ at: scheduledAt.getTime(), action }) }} className={buttonVariants({ variant: 'ghost', size: 'icon' })}>
              <ActionIcon action={action} />
            </button>
          ))}
        </span>
      )
    })
  ])
  return (
    <DataTable
      columns={columns}
      data={trainings}
      rowId={({ scheduledAt }) => scheduledAt.toISOString()}
      noun="trainings"
      detail={training => open?.at === training.scheduledAt.getTime() && (
        <Change key={open.action} training={training} action={open.action} onDone={() => { setOpen(undefined) }} />
      )}
    />
  )
}
