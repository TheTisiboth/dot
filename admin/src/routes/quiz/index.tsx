import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import {
  type ColumnFiltersState,
  type SortingState,
  columnFilteringFeature,
  createColumnHelper,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFn_arrIncludes,
  filterFn_equals,
  filterFn_includesString,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_datetime,
  tableFeatures,
  useTable
} from '@tanstack/react-table'
import { Fragment, useState } from 'react'
import { ArchiveQuestion } from '@/components/archiveQuestion'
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
const SORTABLE = ['id', 'difficulty', 'asked', 'lastAskedAt'] as const
const PAGE_SIZE = 25
const ICON = buttonVariants({ variant: 'ghost', size: 'icon' })
const INPUT = 'h-9 rounded-md border border-border px-2 text-sm'

/** The table's state, all in the URL so a refresh or a shared link keeps it. */
interface QuizSearch {
  q?: string;
  difficulty?: Difficulty;
  mode?: Mode;
  signal?: boolean;
  /** The archived questions, in place of those in use. */
  archived?: boolean;
  sort?: typeof SORTABLE[number];
  desc?: boolean;
  page?: number;
}

const oneOf = <T,>(values: readonly T[], value: unknown): T | undefined => values.find(candidate => candidate === value)

export const Route = createFileRoute('/quiz/')({
  validateSearch: (search: Record<string, unknown>): QuizSearch => ({
    q: typeof search.q === 'string' && search.q !== '' ? search.q : undefined,
    difficulty: oneOf(DIFFICULTIES, search.difficulty),
    mode: oneOf(MODES, search.mode),
    signal: typeof search.signal === 'boolean' ? search.signal : undefined,
    archived: search.archived === true ? true : undefined,
    sort: oneOf(SORTABLE, search.sort),
    desc: search.desc === true ? true : undefined,
    page: Number.isInteger(search.page) && (search.page as number) > 0 ? search.page as number : undefined
  }),
  loader: ({ context: { orpc, queryClient } }) => queryClient.ensureQueryData(orpc.quizQuestions.queryOptions()),
  component: QuizTable
})

const features = tableFeatures({
  columnFilteringFeature,
  globalFilteringFeature,
  rowSortingFeature,
  rowPaginationFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  filterFns: { includesString: filterFn_includesString, equals: filterFn_equals, arrIncludes: filterFn_arrIncludes },
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic, datetime: sortFn_datetime }
})
const helper = createColumnHelper<typeof features, Question>()
const columns = helper.columns([
  helper.accessor('id', { header: 'Id', sortFn: 'alphanumeric' }),
  helper.accessor('question', { header: 'Question', enableSorting: false }),
  helper.accessor(({ difficulty }) => DIFFICULTIES.indexOf(difficulty), { id: 'difficulty', header: 'Level', sortFn: 'basic', filterFn: 'equals', enableGlobalFilter: false }),
  helper.accessor('modes', { header: 'Modes', filterFn: 'arrIncludes', enableSorting: false, enableGlobalFilter: false }),
  helper.accessor('signal', { header: 'Signal', filterFn: 'equals', enableSorting: false, enableGlobalFilter: false }),
  helper.accessor('asked', { header: 'Asked', sortFn: 'basic', enableGlobalFilter: false }),
  helper.accessor(({ lastAskedAt }) => lastAskedAt ?? undefined, { id: 'lastAskedAt', header: 'Last asked', sortFn: 'datetime', sortUndefined: 'last', enableGlobalFilter: false }),
  helper.display({ id: 'actions', header: 'Actions' })
])

function QuizTable() {
  const { orpc } = Route.useRouteContext()
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: { questions, rounds } } = useSuspenseQuery(orpc.quizQuestions.queryOptions())
  const [archiving, setArchiving] = useState<string>()

  const sorting: SortingState = search.sort ? [{ id: search.sort, desc: search.desc === true }] : []
  const columnFilters: ColumnFiltersState = [
    ...search.difficulty ? [{ id: 'difficulty', value: DIFFICULTIES.indexOf(search.difficulty) }] : [],
    ...search.mode ? [{ id: 'modes', value: search.mode }] : [],
    ...search.signal === undefined ? [] : [{ id: 'signal', value: search.signal }]
  ]
  const table = useTable({
    features,
    columns,
    data: questions.filter(({ archived }) => archived === (search.archived ?? false)),
    globalFilterFn: 'includesString',
    autoResetPageIndex: false,
    state: { globalFilter: search.q ?? '', columnFilters, sorting, pagination: { pageIndex: (search.page ?? 1) - 1, pageSize: PAGE_SIZE } },
    onSortingChange: updater => {
      const [next] = typeof updater === 'function' ? updater(sorting) : updater
      void navigate({ search: previous => ({ ...previous, sort: oneOf(SORTABLE, next?.id), desc: next?.desc === true ? true : undefined, page: undefined }) })
    }
  })
  const refine = (change: Partial<QuizSearch>) => { void navigate({ search: previous => ({ ...previous, ...change, page: undefined }), replace: true }) }
  const goTo = (page: number) => { void navigate({ search: previous => ({ ...previous, page: page > 1 ? page : undefined }) }) }
  const page = (search.page ?? 1)
  const pages = Math.max(table.getPageCount(), 1)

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
      <table className="w-full text-left text-sm [&_tr>*:not(:last-child)]:pr-3">
        <thead>
          {table.getHeaderGroups().map(group => (
            <tr key={group.id} className="border-b border-border">
              {group.headers.map(header => (
                <th key={header.id} className="py-2" aria-sort={header.column.getIsSorted() === 'asc' ? 'ascending' : header.column.getIsSorted() === 'desc' ? 'descending' : undefined}>
                  {header.column.getCanSort()
                    ? <button type="button" onClick={header.column.getToggleSortingHandler()} className="font-semibold"><table.FlexRender header={header} /></button>
                    : <table.FlexRender header={header} />}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map(({ original: question }) => (
            <Fragment key={question.id}>
              <tr className="border-t border-border">
                <td className="py-1"><Link to="/quiz/$id" params={{ id: question.id }} className="underline">{question.id}</Link></td>
                <td className="max-w-sm truncate">{question.question}</td>
                <td>{question.difficulty}</td>
                <td>{question.modes.join(', ')}</td>
                <td>{question.signal ? 'yes' : ''}</td>
                <td>{question.asked}</td>
                <td>{question.lastAskedAt ? formatDay(question.lastAskedAt) : 'never'}</td>
                <td className="whitespace-nowrap">
                  <Link to="/quiz/$id" params={{ id: question.id }} className={ICON}><ActionIcon action="preview" /></Link>
                  <Link to="/quiz/edit/$id" params={{ id: question.id }} className={ICON}><ActionIcon action="edit" /></Link>
                  {!question.archived && <button type="button" onClick={() => { setArchiving(question.id) }} className={ICON}><ActionIcon action="archive" /></button>}
                </td>
              </tr>
              {archiving === question.id && !question.archived && (
                <tr>
                  <td colSpan={columns.length} className="pb-2">
                    <div className="rounded-md bg-muted p-3">
                      <ArchiveQuestion id={question.id} version={question.version} onBack={() => { setArchiving(undefined) }} />
                    </div>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
      <div className="flex items-center gap-3 text-sm">
        <button type="button" disabled={page <= 1} onClick={() => { goTo(page - 1) }} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>Previous</button>
        <span>{`Page ${page} of ${pages}, ${table.getFilteredRowModel().rows.length} questions`}</span>
        <button type="button" disabled={page >= pages} onClick={() => { goTo(page + 1) }} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>Next</button>
      </div>
    </div>
  )
}
