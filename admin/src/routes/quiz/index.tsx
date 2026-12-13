import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { ArchiveQuestion } from '@/components/archiveQuestion'
import { DataTable, columnsOf, tableSearch } from '@/components/dataTable'
import { ActionIcon } from '@/components/ui/actionIcon'
import { buttonVariants } from '@/components/ui/button'
import { formatDay } from '@/format'
import { type Orpc } from '@/orpc'

type Catalog = Awaited<ReturnType<Orpc['quizQuestions']['call']>>
type Question = Catalog['questions'][number]
type Difficulty = Question['difficulty']
type Mode = Question['modes'][number]

const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard']
const MODES: Mode[] = ['outdoor', 'indoor']
const ICON = buttonVariants({ variant: 'ghost', size: 'icon' })
const INPUT = 'h-9 rounded-md border border-border px-2 text-sm'

/** The filters, in the URL like the table's sort and page. */
interface Filters {
  q?: string;
  difficulty?: Difficulty;
  mode?: Mode;
  signal?: boolean;
  /** The archived questions, in place of those in use. */
  archived?: boolean;
}

const oneOf = <T,>(values: readonly T[], value: unknown): T | undefined => values.find(candidate => candidate === value)

export const Route = createFileRoute('/quiz/')({
  validateSearch: (search: Record<string, unknown>): Filters & ReturnType<typeof tableSearch> => ({
    ...tableSearch(search),
    q: typeof search.q === 'string' && search.q !== '' ? search.q : undefined,
    difficulty: oneOf(DIFFICULTIES, search.difficulty),
    mode: oneOf(MODES, search.mode),
    signal: typeof search.signal === 'boolean' ? search.signal : undefined,
    archived: search.archived === true ? true : undefined
  }),
  loader: ({ context: { orpc, queryClient } }) => queryClient.ensureQueryData(orpc.quizQuestions.queryOptions()),
  component: QuizTable
})

const matches = ({ q = '', difficulty, mode, signal, archived = false }: Filters) => (question: Question): boolean =>
  question.archived === archived
  && `${question.id} ${question.question}`.toLowerCase().includes(q.toLowerCase())
  && (difficulty === undefined || question.difficulty === difficulty)
  && (mode === undefined || question.modes.includes(mode))
  && (signal === undefined || question.signal === signal)

const column = columnsOf<Question>()

function QuizTable() {
  const { orpc } = Route.useRouteContext()
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: { questions, rounds } } = useSuspenseQuery(orpc.quizQuestions.queryOptions())
  const [archiving, setArchiving] = useState<string>()

  const refine = (change: Filters) => { void navigate({ search: previous => ({ ...previous, ...change, page: undefined }), replace: true }) }
  const columns = column.columns([
    column.accessor('id', { header: 'Id', sortFn: 'alphanumeric', cell: ({ row }) => <code className="text-xs text-muted-foreground">{row.original.id}</code> }),
    column.accessor('question', {
      header: 'Question',
      sortFn: 'text',
      cell: ({ row: { original: { id, question } } }) => <Link to="/quiz/$id" params={{ id }} className="line-clamp-2 min-w-64 hover:underline">{question}</Link>
    }),
    column.accessor(({ difficulty }) => DIFFICULTIES.indexOf(difficulty), { id: 'difficulty', header: 'Level', sortFn: 'basic', cell: ({ row }) => row.original.difficulty }),
    column.accessor(({ modes }) => modes.join(', '), { id: 'modes', header: 'Modes', sortFn: 'text' }),
    column.accessor(({ signal }) => signal ? 'yes' : '', { id: 'signal', header: 'Signal', sortFn: 'text' }),
    column.accessor('asked', { header: 'Asked', sortFn: 'basic' }),
    column.accessor(({ lastAskedAt }) => lastAskedAt ?? undefined, {
      id: 'lastAskedAt', header: 'Last asked', sortFn: 'datetime', sortUndefined: 'last',
      cell: ({ row: { original: { lastAskedAt } } }) => lastAskedAt ? formatDay(lastAskedAt) : 'never'
    }),
    column.display({
      id: 'actions',
      header: 'Actions',
      cell: ({ row: { original: { id, archived } } }) => (
        <span className="whitespace-nowrap">
          <Link to="/quiz/$id" params={{ id }} className={ICON}><ActionIcon action="preview" /></Link>
          <Link to="/quiz/edit/$id" params={{ id }} className={ICON}><ActionIcon action="edit" /></Link>
          <button type="button" onClick={() => { setArchiving(id) }} className={ICON}><ActionIcon action={archived ? 'unarchive' : 'archive'} /></button>
        </span>
      )
    })
  ])

  return (
    <div className="flex flex-col gap-4">
      <Link to="/quiz/new" className={`${buttonVariants({ size: 'sm' })} self-start`}>New question</Link>
      <ul className="flex gap-6 text-sm">
        {rounds.map(({ mode, round, asked, total }) => <li key={mode}>{`${mode === 'outdoor' ? 'Outdoor' : 'Indoor'}: round ${round}, ${asked} / ${total} asked`}</li>)}
      </ul>
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <label className="flex flex-col gap-1">
          Search
          <input type="search" value={search.q ?? ''} onChange={event => { refine({ q: event.target.value || undefined }) }} className={INPUT} />
        </label>
        <label className="flex flex-col gap-1">
          Level
          <select value={search.difficulty ?? ''} onChange={event => { refine({ difficulty: oneOf(DIFFICULTIES, event.target.value) }) }} className={INPUT}>
            <option value="">Any</option>
            {DIFFICULTIES.map(level => <option key={level} value={level}>{level}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Mode
          <select value={search.mode ?? ''} onChange={event => { refine({ mode: oneOf(MODES, event.target.value) }) }} className={INPUT}>
            <option value="">Any</option>
            {MODES.map(mode => <option key={mode} value={mode}>{mode}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Signal
          <select value={search.signal === undefined ? '' : String(search.signal)} onChange={event => { refine({ signal: event.target.value === '' ? undefined : event.target.value === 'true' }) }} className={INPUT}>
            <option value="">Any</option>
            <option value="true">Hand signals</option>
            <option value="false">Rules</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Status
          <select value={search.archived ? 'archived' : 'inUse'} onChange={event => { refine({ archived: event.target.value === 'archived' ? true : undefined }) }} className={INPUT}>
            <option value="inUse">In use</option>
            <option value="archived">Archived</option>
          </select>
        </label>
      </div>
      <DataTable
        columns={columns}
        data={questions.filter(matches(search))}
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
