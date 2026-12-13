import { useMutation } from '@tanstack/react-query'
import { useRouteContext } from '@tanstack/react-router'
import { submitOutcome } from '@/components/questionForm'
import { buttonVariants } from '@/components/ui/button'

/** Archive, never delete: the id stays in the quiz history; or unarchive. Asks for confirmation first. */
export function ArchiveQuestion({ id, version, archived, onDone }: { id: string; version: number; archived: boolean; onDone: () => void }) {
  const { orpc, queryClient } = useRouteContext({ from: '__root__' })
  const change = useMutation(orpc.submitQuizChange.mutationOptions({
    onSuccess: async result => {
      await queryClient.invalidateQueries({ queryKey: orpc.key() })
      if ('applied' in result) onDone()
    }
  }))
  const outcome = submitOutcome(change.data, change.error)
  if (outcome) return <p role={change.error ? 'alert' : 'status'}>{outcome}</p>
  return (
    <span className="flex items-center gap-2">
      {archived ? 'The quiz can pick it again.' : 'The quiz will no longer pick it.'}
      <button type="button" disabled={change.isPending} onClick={() => { change.mutate({ kind: archived ? 'unarchive' : 'archive', id, baseVersion: version }) }} className={buttonVariants({ size: 'sm' })}>Confirm</button>
      <button type="button" onClick={onDone} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>Back</button>
    </span>
  )
}
