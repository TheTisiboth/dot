import { type ReactNode } from 'react'
import { z } from 'zod'
import { FilterSelect, Filters as FilterRow, anyOf } from '@/components/ui/display/filters'
import { APPLICATION_LABELS, AVAILABILITY_LABELS } from './labels'
import { isStatus } from './status'
import { type Tournament, myAnswer, toAnswer } from './tournament'

/** The list's filters, in the URL: for the `validateSearch` of its route. */
export const tournamentFiltersSchema = z.object({
  /** Mine: none yet or Maybe (`open`), or this one. */
  answer: z.enum(['open', 'in', 'maybe', 'out']).optional().catch(undefined),
  status: z.custom<Tournament['status']>(isStatus).optional().catch(undefined)
})

type Filters = z.infer<typeof tournamentFiltersSchema>

export const NO_FILTERS: Filters = { answer: undefined, status: undefined }

const { answer: answerOf, status: statusOf } = tournamentFiltersSchema.shape

const answered = (answer: Filters['answer']) => (tournament: Tournament): boolean =>
  answer === undefined || (answer === 'open' ? toAnswer(tournament) : myAnswer(tournament) === answer)

export const matchesFilters = ({ answer, status }: Filters) => (tournament: Tournament): boolean =>
  answered(answer)(tournament) && (status === undefined || tournament.status === status)

export function TournamentFilters({ filters: { answer, status }, onChange, children }: { filters: Filters; onChange: (change: Filters) => void; children: ReactNode }) {
  return (
    <FilterRow>
      <FilterSelect label="Your answer" value={answer ?? ''} options={anyOf({ open: 'To answer', ...AVAILABILITY_LABELS })} onPick={value => { onChange({ answer: answerOf.parse(value) }) }} />
      <FilterSelect wide label="Our application" value={status ?? ''} options={anyOf(APPLICATION_LABELS)} onPick={value => { onChange({ status: statusOf.parse(value) }) }} />
      {children}
    </FilterRow>
  )
}
