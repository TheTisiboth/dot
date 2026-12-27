import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { type ReactNode } from 'react'
import { Card } from '@/components/ui/layout/card'
import { SectionTitle } from '@/components/ui/layout/sectionTitle'
import { type SectionName } from './sections'

/** Settings that go together, on one list with the others. */
export function SettingsSections({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <SectionTitle>{title}</SectionTitle>
      <Card className="divide-y divide-border py-1 sm:py-1">{children}</Card>
    </section>
  )
}

/** Opens the section `name`, or closes it, in the page's address. */
function Opener({ name, open, children }: { name: SectionName; open: boolean; children: ReactNode }) {
  return (
    <Link to="/settings" search={previous => ({ ...previous, section: open ? undefined : name })} replace resetScroll={false} aria-expanded={open} className="flex min-w-0 flex-1 gap-2 rounded-control">
      <ChevronRight aria-hidden className={`mt-1 size-4 shrink-0 transition-transform ${open ? 'rotate-90' : ''}`} />
      {children}
    </Link>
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
        {name ? <Opener name={name} open={open}>{heading}</Opener> : <div className="min-w-0 flex-1 pl-6">{heading}</div>}
        {toggle}
      </div>
      {open && <div className="flex flex-col gap-4 pt-4 pl-6">{children}</div>}
    </section>
  )
}

/** Settings that count only with the checkbox above them: hidden once it is off, unless one is what Save refuses. */
export function Dependent({ enabled, invalid, children }: { enabled: boolean; invalid: boolean; children: ReactNode }) {
  return (enabled || invalid) && <div className="pl-6">{children}</div>
}
