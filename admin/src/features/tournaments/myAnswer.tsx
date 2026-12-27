import { useMutation, useSuspenseQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Refusal } from '@/components/ui/feedback/refusal'
import { useOrpc } from '@/lib/orpc'
import { useOptimisticSave } from '@/lib/useOptimisticSave'
import { AnswerChoices } from './answerChoices'
import { AnswerForm } from './answerForm'
import { GivenAnswer } from './givenAnswer'
import { type Availability, type Tournament, meIn } from './tournament'

/** What I played as in the latest tournament I answered for. */
const myLastMatching = (tournaments: Tournament[]) => tournaments.map(tournament => meIn(tournament)?.matching).filter(Boolean).at(-1)

/** My answer for a tournament: one tap, once the panel knows what I play as. `large` in a card of its own. */
export function MyAnswer({ tournament, large = false }: { tournament: Tournament; large?: boolean }) {
  const { id, details: { name } } = tournament
  const orpc = useOrpc()
  const { data: lastMatching } = useSuspenseQuery(orpc.tournaments.queryOptions({ select: myLastMatching }))
  /** The answer the form opens with, while it is open. */
  const [editing, setEditing] = useState<Availability>()
  /** The button that changes it takes the focus of the form or the choices it replaces. */
  const [closed, setClosed] = useState(false)
  const close = () => {
    setEditing(undefined)
    setClosed(true)
  }
  const answer = useMutation(orpc.setAvailability.mutationOptions({ onSuccess: close }))
  const me = meIn(tournament)
  const { shown: sent, pending: sending, save: send } = useOptimisticSave(me?.availability, answer.mutateAsync, input => input.availability)
  const matching = me?.matching ?? lastMatching

  const pick = (availability: Availability) => {
    if (availability === 'out') send({ id, availability, matching })
    else if (matching) send({ id, availability, matching })
    else setEditing(availability)
  }

  if (me && !editing) return <GivenAnswer player={me} large={large} focused={closed} onChange={() => { setEditing(me.availability) }} />
  return (
    <div className="flex w-full flex-col items-start gap-2">
      <p className="font-medium">Can you play?</p>
      {editing
        ? <AnswerForm name={name} draft={{ id, availability: editing, matching, note: me?.note }} first={!me} sending={sending} onSend={send} onBack={close} />
        : <AnswerChoices name={name} shown={sent} disabled={sending} onPick={pick} />}
      <Refusal error={answer.error} />
    </div>
  )
}
