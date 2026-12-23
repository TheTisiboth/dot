import { BackToTactics } from './backToTactics'

/** For a tactic id the list does not hold, or no longer. */
export function TacticNotFound() {
  return (
    <div className="flex flex-col gap-2 text-sm">
      <BackToTactics />
      <p>This tactic is not there, or no longer.</p>
    </div>
  )
}
