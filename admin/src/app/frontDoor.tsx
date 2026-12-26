import { type ReactNode } from 'react'
import clubDisc from '@/assets/clubDisc.svg'

/** In the middle of the window, on the ground. */
export function Centered({ children }: { children: ReactNode }) {
  return (
    <main className="pointer-events-none flex flex-1 items-center justify-center p-6 *:pointer-events-auto">
      <div className="group flex w-full max-w-md flex-col items-center gap-5 text-center motion-safe:animate-rise">{children}</div>
    </main>
  )
}

/** The club's disc and the panel's name, over the way in. */
export function FrontDoor({ children }: { children: ReactNode }) {
  return (
    <Centered>
      <img src={clubDisc} alt="Hundflachwerfen, Ultimate Berlin" width={448} height={448} className="h-auto w-full motion-safe:group-has-[a:hover]:animate-flip" />
      <h1 className="font-ink text-5xl leading-none">dot</h1>
      {children}
    </Centered>
  )
}
