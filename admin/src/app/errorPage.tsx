import { type ErrorComponentProps, useLocation } from '@tanstack/react-router'
import { ButtonAnchor, ButtonLink } from '@/components/ui/actions/buttonLink'
import { Page } from '@/components/ui/layout/page'
import { Speech } from '@/components/ui/feedback/speech'
import { isRefusedWith } from '@/lib/errors'
import { Centered, FrontDoor } from './frontDoor'
import { inTelegram } from './telegramApp'

/** The way in; `href` is the page to come back to. */
function SignedOut({ href }: { href: string }) {
  return (
    <FrontDoor>
      <p lang="de" className="text-lg text-balance">Alles für den Dackel, alles für den Club</p>
      <p>Trainings, tournaments, tactics and the rules quiz, for members of the team chat.</p>
      {/* Inside Telegram, its login page cannot hand over to the app it is already in: the bot's Mini App knows who opens it */}
      <ButtonAnchor href={`${inTelegram() ? '/auth/telegram-app' : '/auth/login'}?to=${encodeURIComponent(href)}`}>Log in with Telegram</ButtonAnchor>
    </FrontDoor>
  )
}

function NotInTheChats({ href }: { href: string }) {
  return (
    <Centered>
      <Speech>
        <h1 className="font-semibold">Only members of the team chat can use the panel.</h1>
        <p>Ask a teammate to add you to it in Telegram, then try again.</p>
      </Speech>
      <div className="flex flex-wrap justify-center gap-2">
        <ButtonAnchor href={href}>Try again</ButtonAnchor>
        <ButtonAnchor href="/auth/logout" variant="outline">Log out</ButtonAnchor>
      </div>
    </Centered>
  )
}

function Broken({ href, message }: { href: string; message: string }) {
  return (
    <Centered>
      <Speech>
        <h1 className="font-semibold">The page could not load</h1>
        <p>Check your connection and try again. If it keeps failing, send an admin this message:</p>
        <p className="text-sm text-muted-foreground wrap-anywhere">{message}</p>
      </Speech>
      <ButtonAnchor href={href}>Try again</ButtonAnchor>
    </Centered>
  )
}

/** Instead of the whole panel: signed out, in none of the chats, or broken. */
export function RootError({ error }: ErrorComponentProps) {
  const { href } = useLocation()
  if (isRefusedWith(error, 'UNAUTHORIZED')) return <SignedOut href={href} />
  if (isRefusedWith(error, 'FORBIDDEN')) return <NotInTheChats href={href} />
  return <Broken href={href} message={error instanceof Error ? error.message : String(error)} />
}

/** Instead of the whole panel, in Telegram Web's frame, where the browser drops its cookies: a link to it in a tab of its own. */
export function OpenInTab({ href }: { href: string }) {
  return (
    <FrontDoor>
      <ButtonAnchor href={href} target="_blank" rel="noopener">Open the panel in a new tab</ButtonAnchor>
    </FrontDoor>
  )
}

/** Instead of one page, inside the layout: the person may not open it, or what the root says of the rest. */
export function PageError(props: ErrorComponentProps) {
  if (!isRefusedWith(props.error, 'FORBIDDEN')) return <RootError {...props} />
  return (
    <Page title="You do not have access to this page">
      <Speech><p>It is for trainers and admins. Need something changed there? Ask one of them.</p></Speech>
      <ButtonLink to="/" className="self-start">Back to the overview</ButtonLink>
    </Page>
  )
}
