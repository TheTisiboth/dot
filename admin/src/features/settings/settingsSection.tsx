import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { type ReactNode } from 'react'
import { Card } from '@/components/ui/card'
import { SectionTitle } from '@/components/ui/sectionTitle'

export const SECTIONS = ['trainings', 'quiz', 'tournaments', 'season', 'data', 'calendar'] as const
export type SectionName = typeof SECTIONS[number]

const isUnder = (path: string, prefixes: readonly string[]): boolean => prefixes.some(prefix => path === prefix || path.startsWith(`${prefix}.`) || path.startsWith(`${prefix}[`))

/** Whether a field under one of `prefixes` is invalid, from a form's errors. */
export const isInvalid = (errors: readonly unknown[], prefixes: readonly string[]): boolean =>
  errors.flatMap(error => Object.keys(error ?? {})).some(path => isUnder(path, prefixes))

/** A number in a summary, which shows the fields before they are checked: one may be blank. */
export const numberText = (value: number): string => Number.isNaN(value) ? '…' : String(value)

/** Settings that go together, on one list with the others. */
export function SettingsSections({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <SectionTitle>{title}</SectionTitle>
      <Card className="divide-y divide-border py-1 sm:py-1">{children}</Card>
    </section>
  )
}

interface SectionProps {
  title: string;
  /** What the bot does now, in one line. */
  summary: string;
  /** Its main switch, if it has one. */
  toggle?: ReactNode;
  /** Its name in the page's address, if it opens. */
  name?: SectionName;
  opened?: SectionName;
  /** Opened whatever the address says: a hidden invalid field would have Save refuse with nothing to see. */
  invalid?: boolean;
  children?: ReactNode;
}

/** One line saying what the bot does, which opens on its settings in place. */
export function SettingsSection({ title, summary, toggle, name, opened, invalid = false, children }: SectionProps) {
  const open = invalid || (name !== undefined && name === opened)
  const heading = (
    <span className="flex min-w-0 flex-col">
      <span className="text-base font-bold">{title}</span>
      <span className="text-sm text-muted-foreground">{invalid ? 'Something to fix below' : summary}</span>
    </span>
  )
  return (
    <section aria-label={title} className="py-4">
      <div className="flex items-start justify-between gap-3">
        {name
          ? (
              <Link to="/settings" search={previous => ({ ...previous, section: open ? undefined : name })} replace resetScroll={false} aria-expanded={open} className="flex min-w-0 flex-1 gap-2 rounded-control">
                <ChevronRight aria-hidden className={`mt-1 size-4 shrink-0 transition-transform ${open ? 'rotate-90' : ''}`} />
                {heading}
              </Link>
            )
          : <div className="min-w-0 flex-1 pl-6">{heading}</div>}
        {toggle}
      </div>
      {open && <div className="flex flex-col gap-4 pt-4 pl-6">{children}</div>}
    </section>
  )
}
