import { useMutation } from '@tanstack/react-query'
import { useRouteContext } from '@tanstack/react-router'
import { submitOutcome } from '@/components/questionForm'
import { buttonVariants } from '@/components/ui/button'

/** Archive, never delete: the id stays in the quiz history. Asks for confirmation first. */
export function ArchiveQuestion({ id, version, onBack }: { id: string; version: number; onBack: () => void }) {
  const { orpc, queryClient } = useRouteContext({ from: '__root__' })
  const archive = useMutation(orpc.submitQuizChange.mutationOptions({
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: orpc.key() }) }
  }))
  const outcome = submitOutcome(archive.data, archive.error)
  if (outcome) return <p role={archive.error ? 'alert' : 'status'}>{outcome}</p>
  return (
    <span className="flex items-center gap-2">
      The quiz will never pick it again.
      <button type="button" disabled={archive.isPending} onClick={() => { archive.mutate({ kind: 'archive', id, baseVersion: version }) }} className={buttonVariants({ size: 'sm' })}>Confirm</button>
      <button type="button" onClick={onBack} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>Back</button>
    </span>
  )
}
