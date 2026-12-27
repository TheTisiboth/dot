import { type ReactNode, useEffect } from 'react'

/** Every page, its title the browser tab's too: the `back` link of one opened from a list, its title with what stands `beside` it, its `actions`, then its content over the full width. */
export function Page({ title, back, beside, actions, children }: { title: string; back?: ReactNode; beside?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  useEffect(() => { document.title = `${title} · dot` }, [title])
  return (
    <div className="flex flex-col gap-5 text-sm">
      {back}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="font-ink text-4xl leading-none text-balance wrap-anywhere sm:text-5xl">{title}</h1>
          {beside}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  )
}
