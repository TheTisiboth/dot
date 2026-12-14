import { type ReactNode } from 'react'

/** Settings that go together, under a title. */
export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex w-full max-w-xl min-w-0 flex-col gap-3 rounded-md border border-border bg-card p-4">
      <legend className="px-1 font-semibold">{title}</legend>
      {children}
    </fieldset>
  )
}
