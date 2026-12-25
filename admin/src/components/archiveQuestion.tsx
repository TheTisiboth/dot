import { useMutation } from '@tanstack/react-query'
import { useCan } from '@/auth'
import { submitOutcome } from '@/components/questionForm'
import { Confirm } from '@/components/ui/confirm'
import { Panel } from '@/components/ui/panel'
import { useOrpc } from '@/orpc'

/** A user's is only a request: their button must not promise more. */
const TEXTS = {
  now: {
    archive: { label: 'Archive', question: 'Archive this question? The quiz will no longer pick it.' },
    unarchive: { label: 'Unarchive', question: 'Unarchive this question? The quiz can pick it again.' }
  },
  request: {
    archive: { label: 'Ask to archive', question: 'Ask to archive this question? The quiz can still pick it until a trainer approves.' },
    unarchive: { label: 'Ask to unarchive', question: 'Ask to unarchive this question? The quiz can pick it again once a trainer approves.' }
  }
}

/** Archive, never delete: the id stays in the quiz history; or unarchive. Asks for confirmation first. */
export function ArchiveQuestion({ id, version, archived, onDone }: { id: string; version: number; archived: boolean; onDone: () => void }) {
  const orpc = useOrpc()
  const change = useMutation(orpc.submitQuizChange.mutationOptions({
    onSuccess: result => { if ('applied' in result) onDone() }
  }))
  const outcome = submitOutcome(change.data, change.error)
  const action = archived ? 'unarchive' : 'archive'
  const texts = useCan()('reviewQuizChanges') ? TEXTS.now[action] : TEXTS.request[action]
  if (outcome) return <Panel label={texts.label}><p role={change.error ? 'alert' : 'status'}>{outcome}</p></Panel>
  return (
    <Confirm
      {...texts}
      pending={change.isPending}
      error={null}
      onConfirm={() => { change.mutate({ kind: action, id, baseVersion: version }) }}
      onBack={onDone}
    />
  )
}
