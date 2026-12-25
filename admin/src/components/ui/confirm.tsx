import { Button } from './button'
import { Panel } from './panel'
import { Refusal } from './refusal'

/** The question before what cannot be taken back or tells the team; `danger` for what deletes. */
export function Confirm({ label, question, danger = false, pending, error, onConfirm, onBack }: { label: string; question: string; danger?: boolean; pending: boolean; error: Error | null; onConfirm: () => void; onBack: () => void }) {
  return (
    <Panel label={label}>
      <p className="w-full font-medium">{question}</p>
      <Button variant={danger ? 'danger' : 'default'} size="sm" disabled={pending} onClick={onConfirm}>{pending ? 'One moment…' : 'Confirm'}</Button>
      <Button variant="outline" size="sm" onClick={onBack}>Back</Button>
      <Refusal error={error} className="w-full" />
    </Panel>
  )
}
