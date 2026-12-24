import { Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'

const LISTS = { '/tactics': 'Back to the tactics', '/tournaments': 'Back to the tournaments', '/quiz': 'Back to the questions' }

export function BackLink({ to }: { to: keyof typeof LISTS }) {
  return (
    <Link to={to} className="flex items-center gap-2 self-start underline hover:no-underline">
      <ArrowLeft aria-hidden className="size-4" />
      {LISTS[to]}
    </Link>
  )
}
