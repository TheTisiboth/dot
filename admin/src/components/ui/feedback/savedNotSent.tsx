import { type ReactNode } from 'react'
import { Alert } from './alert'

/** In place of a form whose change is saved, but not in the team's chat; `link` opens what was saved. */
export function SavedNotSent({ children, link }: { children: string; link: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2 text-sm">
      <Alert>{`Saved, but the bot could not ${children}`}</Alert>
      {link}
    </div>
  )
}
