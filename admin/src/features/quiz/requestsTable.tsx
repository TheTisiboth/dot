import { useSuspenseQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { DataTable } from '@/components/ui/display/dataTable'
import { Pill } from '@/components/ui/display/pill'
import { columnsOf } from '@/components/ui/display/table/tableFeatures'
import { useCan } from '@/lib/auth'
import { formatDateTime } from '@/lib/format'
import { type ApiOutputs, useOrpc } from '@/lib/orpc'
import { requestEffect } from './requestEffect'
import { RequestReview } from './requestReview'

type Request = ApiOutputs['quizRequests'][number]

const KIND_LABELS = { create: 'New', update: 'Edit', archive: 'Archive', unarchive: 'Unarchive' }
const STATUS_LABELS = { pending: 'Waiting', approved: 'Approved', rejected: 'Rejected' }
const STATUS_TONES = { pending: 'warning', approved: 'success', rejected: 'danger' } as const

const statusText = ({ status, reason }: Request): string => reason ? `${STATUS_LABELS[status]}: ${reason}` : STATUS_LABELS[status]

function Status({ status, reason }: Request) {
  return (
    <div className="inline-flex flex-col items-start gap-1 align-top">
      <Pill tone={STATUS_TONES[status]}>{STATUS_LABELS[status]}</Pill>
      {reason && <span className="max-w-xs text-muted-foreground">{reason}</span>}
    </div>
  )
}

function WaitingReview({ id, status, effect }: Request) {
  const can = useCan()
  return status === 'pending' && can('reviewQuizChanges') && <RequestReview id={id} stale={effect?.stale === true} />
}

function ChangeText({ kind, questionId, question, answer }: Request) {
  return (
    <div className="max-w-md">
      {`${KIND_LABELS[kind]} `}
      <code className="text-xs text-muted-foreground">{questionId}</code>
      {' '}
      {kind === 'create' ? question : <Link to="/quiz/$id" params={{ id: questionId }} className="link">{question}</Link>}
      {answer && <p className="text-muted-foreground">{`✅ ${answer}`}</p>}
    </div>
  )
}

const column = columnsOf<Request>()
const columns = column.columns([
  column.accessor('createdAt', { header: 'When', sortFn: 'datetime', cell: ({ row }) => formatDateTime(row.original.createdAt) }),
  column.accessor('requester', { header: 'By', sortFn: 'text' }),
  column.display({ id: 'change', header: 'Change', cell: ({ row }) => <ChangeText {...row.original} /> }),
  column.accessor(statusText, { id: 'status', header: 'Status', sortFn: 'text', cell: ({ row }) => <Status {...row.original} /> }),
  column.display({ id: 'review', header: () => <span className="sr-only">Review</span>, cell: ({ row }) => <WaitingReview {...row.original} /> })
])

/** The changes asked for, each with its review for whoever may. */
export function RequestsTable() {
  const { data: requests } = useSuspenseQuery(useOrpc().quizRequests.queryOptions())
  return <DataTable columns={columns} data={requests} rowId={({ id }) => String(id)} noun="quiz change requests" detail={requestEffect} />
}
