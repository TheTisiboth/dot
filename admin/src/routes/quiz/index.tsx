import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { DIFFICULTIES, MODES } from '#contract'
import { useCan } from '@/auth'
import { ArchiveQuestion } from '@/components/archiveQuestion'
import { DataTable, columnsOf, tableSearch } from '@/components/dataTable'
import { type Filters, QuizFilters, matchesFilters, quizFilters } from '@/components/quizFilters'
import { ActionIcon } from '@/components/ui/actionIcon'
import { Button, buttonVariants } from '@/components/ui/button'
import { formatDay } from '@/format'
import { type ApiOutputs } from '@/orpc'

type Question = ApiOutputs['quizQuestions']['questions'][number]

const ICON = buttonVariants({ variant: 'ghost', size: 'icon' })

export const Route = createFileRoute('/quiz/')({
  validateSearch: (search: Record<string, unknown>): Filters & ReturnType<typeof tableSearch> => ({ ...tableSearch(search), ...quizFilters(search) }),
  loader: ({ context: { orpc, queryClient } }) => queryClient.ensureQueryData(orpc.quizQuestions.queryOptions()),
  component: QuizTable
})

const column = columnsOf<Question>()

function QuizTable() {
  const { orpc } = Route.useRouteContext()
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: { questions, flagging } } = useSuspenseQuery(orpc.quizQuestions.queryOptions())
  const [archiving, setArchiving] = useState<string>()
  const can = useCan()
  // A link saved while flagging was on must not empty the table, with no filter to lift
  const filters = flagging || search.status !== 'flagged' ? search : { ...search, status: undefined }

  const refine = (change: Filters) => { void navigate({ search: previous => ({ ...previous, ...change, page: undefined }), replace: true }) }
  const columns = column.columns([
    column.accessor('id', { header: 'Id', sortFn: 'alphanumeric', cell: ({ row }) => <code className="text-xs text-muted-foreground">{row.original.id}</code> }),
    column.accessor('question', {
      header: 'Question',
      sortFn: 'text',
      cell: ({ row: { original: { id, question } } }) => <Link to="/quiz/$id" params={{ id }} className="line-clamp-2 min-w-64 hover:underline">{question}</Link>
    }),
    column.accessor(({ difficulty }) => DIFFICULTIES.indexOf(difficulty), { id: 'difficulty', header: 'Level', sortFn: 'basic', cell: ({ row }) => row.original.difficulty }),
    column.accessor(({ modes }) => modes.length === MODES.length ? 'both' : modes.join(', '), { id: 'modes', header: 'Indoor / outdoor', sortFn: 'text' }),
    column.accessor(({ signal }) => signal ? 'Hand signal' : 'Rules', { id: 'signal', header: 'Type', sortFn: 'text' }),
    column.accessor('asked', { header: 'Asked', sortFn: 'basic' }),
    column.accessor(({ lastAskedAt }) => lastAskedAt ?? undefined, {
      id: 'lastAskedAt', header: 'Last asked', sortFn: 'datetime', sortUndefined: 'last',
      cell: ({ row: { original: { lastAskedAt } } }) => lastAskedAt ? formatDay(lastAskedAt) : 'never'
    }),
    ...(flagging ? [column.accessor('flags', { header: 'Flags', sortFn: 'basic' })] : []),
    column.display({
      id: 'actions',
      header: 'Actions',
      cell: ({ row: { original: { id, archived } } }) => (
        <span className="whitespace-nowrap">
          <Link to="/quiz/$id" params={{ id }} className={ICON}><ActionIcon action="preview" /></Link>
          <Link to="/quiz/edit/$id" params={{ id }} className={ICON}><ActionIcon action="edit" /></Link>
          {can('suggestQuizChanges') && <Button variant="ghost" size="icon" onClick={() => { setArchiving(id) }}><ActionIcon action={archived ? 'unarchive' : 'archive'} /></Button>}
        </span>
      )
    })
  ])

  return (
    <div className="flex flex-col gap-4">
      <Link to="/quiz/new" className={`${buttonVariants({ size: 'sm' })} self-start`}>New question</Link>
      <QuizFilters filters={filters} flagging={flagging} onChange={refine} />
      <DataTable
        columns={columns}
        data={questions.filter(matchesFilters(filters))}
        rowId={({ id }) => id}
        noun="questions"
        detail={({ id, version, archived }) => archiving === id && (
          <div className="rounded-md bg-muted p-3">
            <ArchiveQuestion id={id} version={version} archived={archived} onDone={() => { setArchiving(undefined) }} />
          </div>
        )}
      />
    </div>
  )
}
