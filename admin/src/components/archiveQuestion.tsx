import { useMutation } from '@tanstack/react-query'
import { submitOutcome } from '@/components/questionForm'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/panel'
import { useOrpc } from '@/orpc'

/** Archive, never delete: the id stays in the quiz history; or unarchive. Asks for confirmation first. */
export function ArchiveQuestion({ id, version, archived, onDone }: { id: string; version: number; archived: boolean; onDone: () => void }) {
  const orpc = useOrpc()
  const change = useMutation(orpc.submitQuizChange.mutationOptions({
    onSuccess: result => { if ('applied' in result) onDone() }
  }))
  const outcome = submitOutcome(change.data, change.error)
  const label = archived ? 'Unarchive' : 'Archive'
  if (outcome) return <Panel label={label}><p role={change.error ? 'alert' : 'status'}>{outcome}</p></Panel>
  return (
    <Panel label={label}>
      <p className="w-full font-medium">{archived ? 'Unarchive this question? The quiz can pick it again.' : 'Archive this question? The quiz will no longer pick it.'}</p>
      <Button size="sm" disabled={change.isPending} onClick={() => { change.mutate({ kind: archived ? 'unarchive' : 'archive', id, baseVersion: version }) }}>Confirm</Button>
      <Button variant="outline" size="sm" onClick={onDone}>Back</Button>
    </Panel>
  )
}
