import { useMutation } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Confirm } from '@/components/ui/feedback/confirm'
import { useOrpc } from '@/lib/orpc'

export function DeleteTactic({ id, onBack }: { id: number; onBack: () => void }) {
  const orpc = useOrpc()
  const navigate = useNavigate()
  const remove = useMutation(orpc.deleteTactic.mutationOptions({ onSuccess: async () => { await navigate({ to: '/tactics' }) } }))
  return (
    <Confirm danger label="Delete the tactic" question="Delete this tactic for good, with its pictures and videos?" pending={remove.isPending} error={remove.error} onConfirm={() => { remove.mutate({ id }) }} onBack={onBack} />
  )
}
