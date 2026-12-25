import { ORPCError } from '@orpc/client'
import { type ErrorComponentProps, Link, useLocation } from '@tanstack/react-router'
import { type ReactNode } from 'react'
import clubDisc from '@/assets/clubDisc.svg'
import { buttonVariants } from '@/components/ui/button'
import { Page } from '@/components/ui/page'
import { Speech } from '@/components/ui/speech'
import { inTelegram } from '@/telegramApp'

function Centered({ children }: { children: ReactNode }) {
  return (
    <main className="pointer-events-none flex flex-1 items-center justify-center p-6 *:pointer-events-auto">
      <div className="group flex w-full max-w-md flex-col items-center gap-5 text-center motion-safe:animate-rise">{children}</div>
    </main>
  )
}

/** The club's disc and the panel's name, over the way in. */
function FrontDoor({ children }: { children: ReactNode }) {
  return (
    <Centered>
      <img src={clubDisc} alt="Hundflachwerfen, Ultimate Berlin" width={448} height={448} className="h-auto w-full motion-safe:group-has-[a:hover]:animate-flip" />
      <h1 className="font-ink text-5xl leading-none">dot</h1>
      {children}
    </Centered>
  )
}

/** Instead of the whole panel: signed out, in none of the chats, or broken. */
export function RootError({ error }: ErrorComponentProps) {
  const { href } = useLocation()
  if (error instanceof ORPCError && error.code === 'UNAUTHORIZED') {
    return (
      <FrontDoor>
        <p lang="de" className="text-lg text-balance">Alles für den Dackel, alles für den Club</p>
        <p>Trainings, tournaments, tactics and the rules quiz, for members of the team chat.</p>
        {/* Inside Telegram, its login page cannot hand over to the app it is already in: the bot's Mini App knows who opens it */}
        <a href={`${inTelegram() ? '/auth/telegram-app' : '/auth/login'}?to=${encodeURIComponent(href)}`} className={buttonVariants()}>Log in with Telegram</a>
      </FrontDoor>
    )
  }
  if (error instanceof ORPCError && error.code === 'FORBIDDEN') {
    return (
      <Centered>
        <Speech>
          <h1 className="font-semibold">Only members of the team chat can use the panel.</h1>
          <p>Ask a teammate to add you to it in Telegram, then try again.</p>
        </Speech>
        <div className="flex flex-wrap justify-center gap-2">
          <a href={href} className={buttonVariants()}>Try again</a>
          <a href="/auth/logout" className={buttonVariants({ variant: 'outline' })}>Log out</a>
        </div>
      </Centered>
    )
  }
  return (
    <Centered>
      <Speech>
        <h1 className="font-semibold">The page could not load</h1>
        <p>Check your connection and try again. If it keeps failing, send an admin this message:</p>
        <p className="text-sm text-muted-foreground wrap-anywhere">{error instanceof Error ? error.message : String(error)}</p>
      </Speech>
      <a href={href} className={buttonVariants()}>Try again</a>
    </Centered>
  )
}

/** Instead of the whole panel, in Telegram Web's frame, where the browser drops its cookies: a link to it in a tab of its own. */
export function OpenInTab({ href }: { href: string }) {
  return (
    <FrontDoor>
      <a href={href} target="_blank" rel="noopener" className={buttonVariants()}>Open the panel in a new tab</a>
    </FrontDoor>
  )
}

/** Instead of one page, inside the layout: the person may not open it, or what the root says of the rest. */
export function PageError(props: ErrorComponentProps) {
  if (!(props.error instanceof ORPCError && props.error.code === 'FORBIDDEN')) return <RootError {...props} />
  return (
    <Page title="You do not have access to this page">
      <Speech><p>It is for trainers and admins. Need something changed there? Ask one of them.</p></Speech>
      <Link to="/" className={`${buttonVariants()} self-start`}>Back to the overview</Link>
    </Page>
  )
}
