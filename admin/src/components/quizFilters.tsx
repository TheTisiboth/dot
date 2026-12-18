import { z } from 'zod'
import { DIFFICULTIES, MODES } from '#contract'
import { INPUT } from '@/components/ui/input'
import { Labelled } from '@/components/ui/labelled'
import { type ApiOutputs } from '@/orpc'

type Question = ApiOutputs['quizQuestions']['questions'][number]

/** The quiz table's filters, in the URL like its sort and page: for the `validateSearch` of its route. */
export const quizFiltersSchema = z.object({
  q: z.string().min(1).optional().catch(undefined),
  difficulty: z.enum(DIFFICULTIES).optional().catch(undefined),
  mode: z.enum(MODES).optional().catch(undefined),
  signal: z.boolean().optional().catch(undefined),
  /** The archived questions, or those in use that someone flagged, in place of all in use. */
  status: z.enum(['archived', 'flagged']).optional().catch(undefined)
})

export type Filters = z.infer<typeof quizFiltersSchema>

const { difficulty: difficultyOf, mode: modeOf, status: statusOf } = quizFiltersSchema.shape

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

export function QuizFilters({ filters, onChange }: { filters: Filters; onChange: (change: Filters) => void }) {
  const { q = '', difficulty = '', mode = '', signal = '', status = '' } = filters
  return (
    <div className="flex flex-wrap items-end gap-3 text-sm">
      <Labelled label="Search">
        <input type="search" value={q} onChange={event => { onChange({ q: event.target.value || undefined }) }} className={INPUT} />
      </Labelled>
      <FilterSelect label="Level" value={difficulty} options={[ANY, ...DIFFICULTIES.map(sameText)]} onPick={value => { onChange({ difficulty: difficultyOf.parse(value) }) }} />
      <FilterSelect label="Indoor / outdoor" value={mode} options={[ANY, ...MODES.map(sameText)]} onPick={value => { onChange({ mode: modeOf.parse(value) }) }} />
      <FilterSelect label="Type" value={String(signal)} options={[ANY, ['false', 'Rules'], ['true', 'Hand signals']]} onPick={value => { onChange({ signal: value === '' ? undefined : value === 'true' }) }} />
      <FilterSelect label="Status" value={status} options={[['', 'In use'], ['flagged', 'Flagged'], ['archived', 'Archived']]} onPick={value => { onChange({ status: statusOf.parse(value) }) }} />
    </div>
  )
}
