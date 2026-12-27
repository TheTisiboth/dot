import { useMutation } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Confirm } from '@/components/ui/feedback/confirm'
import { useOrpc } from '@/lib/orpc'

export function DeleteTournament({ id, onBack }: { id: number; onBack: () => void }) {
  const orpc = useOrpc()
  const navigate = useNavigate()
  const remove = useMutation(orpc.deleteTournament.mutationOptions({ onSuccess: async () => { await navigate({ to: '/tournaments' }) } }))
  return (
    <Confirm danger label="Delete the tournament" question="Delete this tournament for good, with everyone's answers?" pending={remove.isPending} error={remove.error} onConfirm={() => { remove.mutate({ id }) }} onBack={onBack} />
  )
}
