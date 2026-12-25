import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { DIFFICULTIES, MODES } from '#contract'
import { ArchiveQuestion } from '@/components/archiveQuestion'
import { DataTable, columnsOf, tableSearchSchema } from '@/components/ui/dataTable'
import { type Filters, QuizFilters, matchesFilters, quizFiltersSchema } from '@/components/quizFilters'
import { ActionIcon } from '@/components/ui/actionIcon'
import { Button, buttonVariants } from '@/components/ui/button'
import { Page } from '@/components/ui/page'
import { formatDay } from '@/format'
import { type ApiOutputs, useOrpc } from '@/orpc'

type Question = ApiOutputs['quizQuestions']['questions'][number]

const ICON = buttonVariants({ variant: 'outline', size: 'icon' })

export const Route = createFileRoute('/quiz/')({
  validateSearch: tableSearchSchema.extend(quizFiltersSchema.shape),
  loader: ({ context: { orpc, queryClient } }) => queryClient.ensureQueryData(orpc.quizQuestions.queryOptions()),
  component: QuizTable
})

const column = columnsOf<Question>()

function QuizTable() {
  const orpc = useOrpc()
  const filters = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: { questions } } = useSuspenseQuery(orpc.quizQuestions.queryOptions())
  const [archiving, setArchiving] = useState<string>()

  const refine = (change: Filters) => { void navigate({ search: previous => ({ ...previous, ...change, page: undefined }), replace: true }) }
  const columns = column.columns([
    column.accessor('question', {
      header: 'Question',
      sortFn: 'text',
      cell: ({ row: { original: { id, question } } }) => <Link to="/quiz/$id" params={{ id }} className="line-clamp-2 sm:min-w-56 link">{question}</Link>
    }),
    column.accessor('id', { header: 'Id', sortFn: 'alphanumeric', cell: ({ row }) => <code className="text-xs text-muted-foreground">{row.original.id}</code> }),
    column.accessor(({ difficulty }) => DIFFICULTIES.indexOf(difficulty), { id: 'difficulty', header: 'Level', sortFn: 'basic', cell: ({ row }) => row.original.difficulty }),
    column.accessor(({ modes }) => modes.length === MODES.length ? 'both' : modes.join(', '), { id: 'modes', header: 'Indoor / outdoor', sortFn: 'text' }),
    column.accessor(({ signal }) => signal ? 'Hand signal' : 'Rules', { id: 'signal', header: 'Type', sortFn: 'text' }),
    column.accessor('asked', { header: 'Asked', sortFn: 'basic' }),
    column.accessor(({ lastAskedAt }) => lastAskedAt ?? undefined, {
      id: 'lastAskedAt', header: 'Last asked', sortFn: 'datetime', sortUndefined: 'last',
      cell: ({ row: { original: { lastAskedAt } } }) => lastAskedAt ? formatDay(lastAskedAt) : 'never'
    }),
    column.accessor('flags', { header: 'Flags', sortFn: 'basic' }),
    column.display({
      id: 'actions',
      header: 'Actions',
      cell: ({ row: { original: { id, archived } } }) => (
        <span className="inline-flex gap-1.5">
          <Link to="/quiz/$id" params={{ id }} className={ICON}><ActionIcon action="preview" /></Link>
          <Link to="/quiz/edit/$id" params={{ id }} className={ICON}><ActionIcon action="edit" /></Link>
          <Button variant="outline" size="icon" onClick={() => { setArchiving(id) }}><ActionIcon action={archived ? 'unarchive' : 'archive'} /></Button>
        </span>
      )
    })
  ])

  return (
    <Page
      title="Quiz"
      actions={(
        <Link to="/quiz/new" className={buttonVariants({ size: 'sm' })}>
          <Plus aria-hidden className="size-4" />
          Add a question
        </Link>
      )}
    >
      <QuizFilters filters={filters} onChange={refine} />
      <DataTable
        columns={columns}
        data={questions.filter(matchesFilters(filters))}
        rowId={({ id }) => id}
        noun="questions"
        detail={({ id, version, archived }) => archiving === id && <ArchiveQuestion id={id} version={version} archived={archived} onDone={() => { setArchiving(undefined) }} />}
      />
    </Page>
  )
}
