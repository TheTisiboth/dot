import { ORPCError } from '@orpc/client'
import { type ErrorComponentProps, Link, useLocation } from '@tanstack/react-router'
import { type ReactNode } from 'react'
import clubDisc from '@/assets/clubDisc.svg'
import { buttonVariants } from '@/components/ui/button'
import { inTelegram } from '@/telegramApp'

function Centered({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-none flex flex-1 items-center justify-center p-6 *:pointer-events-auto">
      <div className="group flex w-full max-w-md flex-col items-center gap-4 rounded-2xl bg-background p-8 text-center shadow-xl motion-safe:animate-rise">{children}</div>
    </div>
  )
}

/** Instead of the whole panel: signed out, in none of the chats, or broken. */
export function RootError({ error }: ErrorComponentProps) {
  const { href } = useLocation()
  if (error instanceof ORPCError && error.code === 'UNAUTHORIZED') {
    return (
      <Centered>
        <img src={clubDisc} alt="Hundflachwerfen, Ultimate Berlin" width={320} height={320} className="h-auto w-[76%] motion-safe:group-has-[a:hover]:animate-flip" />
        <h1 className="text-2xl font-semibold">dot admin</h1>
        <p lang="de" className="text-balance">Alles für den Dackel, alles für den Club</p>
        {/* Inside Telegram, its login page cannot hand over to the app it is already in: the bot's Mini App knows who opens it */}
        <a href={`${inTelegram() ? '/auth/telegram-app' : '/auth/login'}?to=${encodeURIComponent(href)}`} className={buttonVariants()}>Log in with Telegram</a>
      </Centered>
    )
  }
  if (error instanceof ORPCError && error.code === 'FORBIDDEN') {
    return (
      <Centered>
        <p>Only members of the team chat can use the panel.</p>
        <p>Sit, stay, and ask a teammate to add you.</p>
        <a href="/auth/logout" className={buttonVariants({ variant: 'ghost' })}>Log out</a>
      </Centered>
    )
  }
  return <Centered><p>{`Something went wrong: ${error instanceof Error ? error.message : String(error)}`}</p></Centered>
}

/** Instead of the whole panel, in Telegram Web's frame, where the browser drops its cookies: a link to it in a tab of its own. */
export function OpenInTab({ href }: { href: string }) {
  return (
    <Centered>
      <img src={clubDisc} alt="Hundflachwerfen, Ultimate Berlin" width={320} height={320} className="h-auto w-[76%] motion-safe:group-has-[a:hover]:animate-flip" />
      <h1 className="text-2xl font-semibold">dot admin</h1>
      <a href={href} target="_blank" rel="noopener" className={buttonVariants()}>Open the panel in a new tab</a>
    </Centered>
  )
}

/** Instead of one page, inside the layout: the person may not open it, or what the root says of the rest. */
export function PageError(props: ErrorComponentProps) {
  if (!(props.error instanceof ORPCError && props.error.code === 'FORBIDDEN')) return <RootError {...props} />
  return (
    <div className="flex flex-col items-start gap-4">
      <h1 className="text-xl font-semibold">You do not have access to this page</h1>
      <p>It is kept on a short leash.</p>
      <Link to="/" className={buttonVariants()}>Back to the overview</Link>
    </div>
  )
}
