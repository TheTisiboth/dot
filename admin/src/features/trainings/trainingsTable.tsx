import { useSuspenseQuery } from '@tanstack/react-query'
import { Ban, CalendarClock, Megaphone, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { ActionIcon } from '@/components/ui/actions/actionIcon'
import { Button } from '@/components/ui/actions/button'
import { DataTable } from '@/components/ui/display/dataTable'
import { columnsOf } from '@/components/ui/display/table/tableFeatures'
import { formatDateTime } from '@/lib/format'
import { useOrpc } from '@/lib/orpc'
import { AnnounceTraining } from './announceTraining'
import { ChangeTraining } from './changeTraining'
import { TRAINING_ACTION_LABELS, TRAINING_STATE_LABELS } from './labels'
import { playersText } from './playersIn'
import { type Training, type TrainingAction, actionsOn } from './training'
import { TrainingStatus } from './trainingStatus'

function Announced({ announced }: Pick<Training, 'announced'>) {
  if (!announced) return null
  const count = announced.count === undefined ? 'Posted' : playersText(announced.count, announced.threshold)
  return announced.link ? <a className="link" href={announced.link}>{count}</a> : count
}

const ACTION_ICONS = { announce: Megaphone, cancel: Ban, move: CalendarClock, undo: Undo2 }

function Actions({ training, onAct }: { training: Training; onAct: (action: TrainingAction) => void }) {
  return (
    <span className="flex flex-wrap gap-2">
      {actionsOn(training).map(action => (
        <Button key={action} variant="outline" size="icon" onClick={() => { onAct(action) }}><ActionIcon icon={ACTION_ICONS[action]} label={TRAINING_ACTION_LABELS[action]} /></Button>
      ))}
    </span>
  )
}

const column = columnsOf<Training>()
const columnsWith = (onAct: (training: Training, action: TrainingAction) => void) => column.columns([
  column.accessor('startsAt', { header: 'When', sortFn: 'datetime', cell: ({ row }) => formatDateTime(row.original.startsAt) }),
  column.accessor(({ location }) => location.name, { id: 'place', header: 'Place', sortFn: 'text' }),
  column.accessor(({ state }) => TRAINING_STATE_LABELS[state], { id: 'status', header: 'Status', sortFn: 'text', cell: ({ row }) => <TrainingStatus {...row.original} /> }),
  column.display({ id: 'announcement', header: 'Announcement', cell: ({ row }) => <Announced announced={row.original.announced} /> }),
  column.display({ id: 'actions', header: 'Actions', cell: ({ row }) => <Actions training={row.original} onAct={action => { onAct(row.original, action) }} /> })
])

/** The trainings ahead, each with what can be done to it, which opens under its row. */
export function TrainingsTable() {
  const { data: trainings } = useSuspenseQuery(useOrpc().trainings.queryOptions())
  const [open, setOpen] = useState<{ at: number; action: TrainingAction }>()
  const close = () => { setOpen(undefined) }
  return (
    <DataTable
      columns={columnsWith(({ scheduledAt }, action) => { setOpen({ at: scheduledAt.getTime(), action }) })}
      data={trainings}
      rowId={({ scheduledAt }) => scheduledAt.toISOString()}
      noun="trainings"
      detail={training => open?.at === training.scheduledAt.getTime() && (
        open.action === 'announce'
          ? <AnnounceTraining training={training} onDone={close} />
          : <ChangeTraining key={open.action} training={training} change={open.action} onDone={close} />
      )}
    />
  )
}
