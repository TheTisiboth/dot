import { Button } from '@/components/ui/actions/button'
import { Panel, PanelButtons } from '@/components/ui/layout/panel'
import { Refusal } from './refusal'

/** The question before what cannot be taken back or tells the team, its button named by the `label` of the action; `danger` for what deletes. */
export function Confirm({ label, question, danger = false, pending, error, onConfirm, onBack }: { label: string; question: string; danger?: boolean; pending: boolean; error: Error | null; onConfirm: () => void; onBack: () => void }) {
  return (
    <Panel label={label}>
      <p className="w-full font-medium">{question}</p>
      <PanelButtons>
        <Button variant={danger ? 'danger' : 'default'} size="sm" disabled={pending} onClick={onConfirm}>{pending ? 'One moment…' : label}</Button>
        <Button variant="outline" size="sm" onClick={onBack}>Back</Button>
      </PanelButtons>
      <Refusal error={error} className="w-full" />
    </Panel>
  )
}
