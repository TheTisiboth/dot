import { ORPCError } from '@orpc/client'
import { useMutation, useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { Fragment, useState } from 'react'
import { ActionIcon } from '@/components/ui/actionIcon'
import { buttonVariants } from '@/components/ui/button'
import { formatDateTime } from '@/format'
import { type Orpc } from '@/orpc'

export const Route = createFileRoute('/trainings')({
  loader: ({ context: { orpc, queryClient } }) => queryClient.ensureQueryData(orpc.trainings.queryOptions()),
  component: Trainings
})

type Training = Awaited<ReturnType<Orpc['trainings']['call']>>[number]
type Action = 'cancel' | 'move' | 'undo'

const STATE_LABELS = { regular: 'As scheduled', moved: 'Moved', cancelled: 'Cancelled' }
const QUESTIONS = { cancel: 'Cancel this training?', move: 'Move this training?', undo: 'Restore the regular training?' }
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
      <p className="w-full font-medium">{`${QUESTIONS[action]} ${formatDateTime(scheduledAt)}. The team is told if it is announced.`}</p>
      {action === 'move' && (
        <>
          <label className="flex flex-col gap-1">
            New start
            <input name="time" type="time" className={INPUT} />
          </label>
          <label className="flex flex-col gap-1">
            New place
            <input name="place" className={INPUT} />
          </label>
          <label className="flex flex-col gap-1">
            Map link
            <input name="link" type="url" className={INPUT} />
          </label>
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
  const count = announced.count === undefined ? 'posted' : `${announced.count} / ${announced.threshold} in`
  return announced.link ? <a className="underline" href={announced.link}>{count}</a> : count
}

function Trainings() {
  const { orpc } = Route.useRouteContext()
  const { data: trainings } = useSuspenseQuery(orpc.trainings.queryOptions())
  const [open, setOpen] = useState<{ at: number; action: Action }>()
  const actions = ({ state }: Training): Action[] => state === 'regular' ? ['cancel', 'move'] : state === 'moved' ? ['cancel', 'move', 'undo'] : ['undo']
  return (
    <table className="w-full text-left text-sm">
      <thead>
        <tr className="border-b border-border">
          <th className="py-2">Training</th>
          <th>Place</th>
          <th>Status</th>
          <th>Announcement</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        {trainings.map(training => {
          const at = training.scheduledAt.getTime()
          return (
            <Fragment key={at}>
              <tr className="border-t border-border">
                <td className="py-1">{formatDateTime(training.startsAt)}</td>
                <td>{training.location.name}</td>
                <td>{STATE_LABELS[training.state]}</td>
                <td><Announced announced={training.announced} /></td>
                <td className="whitespace-nowrap">
                  {actions(training).map(action => (
                    <button key={action} type="button" onClick={() => { setOpen({ at, action }) }} className={buttonVariants({ variant: 'ghost', size: 'icon' })}>
                      <ActionIcon action={action} />
                    </button>
                  ))}
                </td>
              </tr>
              {open?.at === at && (
                <tr>
                  <td colSpan={5} className="pb-2">
                    <Change key={open.action} training={training} action={open.action} onDone={() => { setOpen(undefined) }} />
                  </td>
                </tr>
              )}
            </Fragment>
          )
        })}
      </tbody>
    </table>
  )
}
