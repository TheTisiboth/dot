import { useOptimistic, useTransition } from 'react'

/** Saves with `mutate`, showing the value of what is saved at once, and `saved` again if refused: the mutation's error says why. */
export const useOptimisticSave = <Value, Input>(saved: Value, mutate: (input: Input) => Promise<unknown>, valueOf: (input: Input) => Value) => {
  const [pending, startTransition] = useTransition()
  const [shown, setShown] = useOptimistic(saved)
  const save = (input: Input) => {
    startTransition(async () => {
      setShown(valueOf(input))
      await mutate(input).catch(() => undefined)
    })
  }
  return { shown, pending, save }
}
