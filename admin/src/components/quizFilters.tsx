import { DIFFICULTIES, MODES } from '#contract'
import { INPUT, Labelled } from '@/components/ui/labelled'
import { type ApiOutputs } from '@/orpc'

type Question = ApiOutputs['quizQuestions']['questions'][number]

const STATUSES = ['archived', 'flagged'] as const

/** The quiz table's filters, in the URL like its sort and page. */
export interface Filters {
  q?: string;
  difficulty?: typeof DIFFICULTIES[number];
  mode?: typeof MODES[number];
  signal?: boolean;
  /** The archived questions, or those in use that someone flagged, in place of all in use. */
  status?: typeof STATUSES[number];
}

const oneOf = <T,>(values: readonly T[], value: unknown): T | undefined => values.find(candidate => candidate === value)

/** For the `validateSearch` of the quiz table's route. */
export const quizFilters = (search: Record<string, unknown>): Filters => ({
  q: typeof search.q === 'string' && search.q !== '' ? search.q : undefined,
  difficulty: oneOf(DIFFICULTIES, search.difficulty),
  mode: oneOf(MODES, search.mode),
  signal: typeof search.signal === 'boolean' ? search.signal : undefined,
  status: oneOf(STATUSES, search.status)
})

export const matchesFilters = ({ q = '', difficulty, mode, signal, status }: Filters) => (question: Question): boolean =>
  question.archived === (status === 'archived')
  && `${question.id} ${question.question}`.toLowerCase().includes(q.toLowerCase())
  && (difficulty === undefined || question.difficulty === difficulty)
  && (mode === undefined || question.modes.includes(mode))
  && (signal === undefined || question.signal === signal)
  && (status !== 'flagged' || question.flags > 0)

type Option = readonly [value: string, text: string]

const ANY: Option = ['', 'Any']
const sameText = (value: string): Option => [value, value]

function FilterSelect({ label, value, options, onPick }: { label: string; value: string; options: Option[]; onPick: (value: string) => void }) {
  return (
    <Labelled label={label}>
      <select value={value} onChange={event => { onPick(event.target.value) }} className={INPUT}>
        {options.map(([option, text]) => <option key={option} value={option}>{text}</option>)}
      </select>
    </Labelled>
  )
}

export function QuizFilters({ filters, flagging, onChange }: { filters: Filters; flagging: boolean; onChange: (change: Filters) => void }) {
  const { q = '', difficulty = '', mode = '', signal = '', status = '' } = filters
  return (
    <div className="flex flex-wrap items-end gap-3 text-sm">
      <Labelled label="Search">
        <input type="search" value={q} onChange={event => { onChange({ q: event.target.value || undefined }) }} className={INPUT} />
      </Labelled>
      <FilterSelect label="Level" value={difficulty} options={[ANY, ...DIFFICULTIES.map(sameText)]} onPick={value => { onChange({ difficulty: oneOf(DIFFICULTIES, value) }) }} />
      <FilterSelect label="Indoor / outdoor" value={mode} options={[ANY, ...MODES.map(sameText)]} onPick={value => { onChange({ mode: oneOf(MODES, value) }) }} />
      <FilterSelect label="Type" value={String(signal)} options={[ANY, ['false', 'Rules'], ['true', 'Hand signals']]} onPick={value => { onChange({ signal: value === '' ? undefined : value === 'true' }) }} />
      <FilterSelect label="Status" value={status} options={[['', 'In use'], ...(flagging ? [['flagged', 'Flagged'] as const] : []), ['archived', 'Archived']]} onPick={value => { onChange({ status: oneOf(STATUSES, value) }) }} />
    </div>
  )
}
