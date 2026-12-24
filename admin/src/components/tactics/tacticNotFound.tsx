import { BackLink } from '@/components/backLink'
import { Page } from '@/components/ui/page'

/** For a tactic id the list does not hold, or no longer. */
export function TacticNotFound() {
  return <Page back={<BackLink to="/tactics" />} title="This tactic is not there, or no longer." />
}
