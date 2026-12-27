import { useMutation } from '@tanstack/react-query'
import { Pill } from '@/components/ui/display/pill'
import { Refusal } from '@/components/ui/feedback/refusal'
import { Select } from '@/components/ui/forms/select'
import { useOrpc } from '@/lib/orpc'
import { useOptimisticSave } from '@/lib/useOptimisticSave'
import { APPLICATION_LABELS } from './labels'
import { type Status, type Tournament } from './tournament'

const TONES = {
  notApplied: 'neutral', applied: 'warning', waitingList: 'warning', acceptedNotReplied: 'warning', acceptedNotConfirmed: 'warning',
  confirmed: 'success', notAccepted: 'danger', cancelled: 'danger'
} as const satisfies Record<Status, string>

export const isStatus = (value: unknown): value is Status => typeof value === 'string' && Object.hasOwn(APPLICATION_LABELS, value)

/** The status of our application. */
export function StatusBadge({ status }: { status: Status }) {
  return <Pill tone={TONES[status]}>{APPLICATION_LABELS[status]}</Pill>
}

/** The same, changed where it is shown. */
export function StatusSelect({ id, status }: Pick<Tournament, 'id' | 'status'>) {
  const orpc = useOrpc()
  const change = useMutation(orpc.setTournamentStatus.mutationOptions())
  const { shown, pending, save } = useOptimisticSave(status, change.mutateAsync, input => input.status)
  return (
    <>
      <Select label="Our application" tone={TONES[shown]} value={shown} disabled={pending} options={Object.entries(APPLICATION_LABELS)} onPick={value => { if (isStatus(value)) save({ id, status: value }) }} className="max-w-full" />
      <Refusal error={change.error} className="w-full" />
    </>
  )
}
