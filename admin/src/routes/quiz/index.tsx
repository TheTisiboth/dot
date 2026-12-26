import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { DIFFICULTIES, MODES } from '#contract'
import { ArchiveQuestion } from '@/features/quiz/archiveQuestion'
import { DataTable } from '@/components/ui/dataTable'
import { columnsOf } from '@/components/ui/table/tableFeatures'
import { tableSearchSchema } from '@/components/ui/table/tableSearch'
import { type Filters, QuizFilters, matchesFilters, quizFiltersSchema } from '@/features/quiz/quizFilters'
import { ActionIcon } from '@/components/ui/actionIcon'
import { Button } from '@/components/ui/button'
import { ButtonLink } from '@/components/ui/buttonLink'
import { Page } from '@/components/ui/page'
import { Speech } from '@/components/ui/speech'
import { QUIZ_LEVEL_LABELS, QUIZ_MODE_LABELS } from '@/features/quiz/labels'
import { formatDay } from '@/lib/format'
import { type ApiOutputs, useOrpc } from '@/lib/orpc'

type Question = ApiOutputs['quizQuestions']['questions'][number]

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
  const shown = questions.filter(matchesFilters(filters))

  const refine = (change: Filters) => { void navigate({ search: previous => ({ ...previous, ...change, page: undefined }), replace: true }) }
  const columns = column.columns([
    column.accessor('question', {
      header: 'Question',
      sortFn: 'text',
      cell: ({ row: { original: { id, question } } }) => <Link to="/quiz/$id" params={{ id }} className="line-clamp-2 sm:min-w-56 link">{question}</Link>
    }),
    column.accessor('id', { header: 'Id', sortFn: 'alphanumeric', cell: ({ row }) => <code className="text-xs text-muted-foreground">{row.original.id}</code> }),
    column.accessor(({ difficulty }) => DIFFICULTIES.indexOf(difficulty), { id: 'difficulty', header: 'Level', sortFn: 'basic', cell: ({ row }) => QUIZ_LEVEL_LABELS[row.original.difficulty] }),
    column.accessor(({ modes }) => modes.length === MODES.length ? 'Both' : modes.map(mode => QUIZ_MODE_LABELS[mode]).join(', '), { id: 'modes', header: 'Indoor / outdoor', sortFn: 'text' }),
    column.accessor(({ signal }) => signal ? 'Hand signal' : 'Rules', { id: 'signal', header: 'Type', sortFn: 'text' }),
    column.accessor('asked', { header: 'Times asked', sortFn: 'basic' }),
    column.accessor(({ lastAskedAt }) => lastAskedAt ?? undefined, {
      id: 'lastAskedAt', header: 'Last asked', sortFn: 'datetime', sortUndefined: 'last',
      cell: ({ row: { original: { lastAskedAt } } }) => lastAskedAt ? formatDay(lastAskedAt) : null
    }),
    column.accessor('flags', { header: 'Flags', sortFn: 'basic', cell: ({ row: { original: { flags } } }) => flags === 0 ? null : flags }),
    column.display({
      id: 'actions',
      header: 'Actions',
      cell: ({ row: { original: { id, archived } } }) => (
        <span className="flex gap-2">
          <ButtonLink to="/quiz/edit/$id" params={{ id }} variant="outline" size="icon"><ActionIcon action="edit" /></ButtonLink>
          <Button variant="outline" size="icon" onClick={() => { setArchiving(id) }}><ActionIcon action={archived ? 'unarchive' : 'archive'} /></Button>
        </span>
      )
    })
  ])

  return (
    <Page
      title="Quiz"
      actions={(
        <ButtonLink to="/quiz/new" size="sm" icon={Plus}>Add a question</ButtonLink>
      )}
    >
      <QuizFilters filters={filters} onChange={refine} />
      {shown.length === 0 && questions.length > 0
        ? (
            <Speech>
              <p>No question matches these filters.</p>
              <Link from={Route.fullPath} search={{}} className="self-start link">Show all</Link>
            </Speech>
          )
        : (
            <DataTable
              columns={columns}
              data={shown}
              rowId={({ id }) => id}
              noun="questions"
              detail={({ id, version, archived }) => archiving === id && <ArchiveQuestion id={id} version={version} archived={archived} onDone={() => { setArchiving(undefined) }} />}
            />
          )}
    </Page>
  )
}
