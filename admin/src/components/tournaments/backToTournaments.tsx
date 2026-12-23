import { Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'

export function BackToTournaments() {
  return (
    <Link to="/tournaments" className="flex items-center gap-2 self-start underline hover:no-underline">
      <ArrowLeft aria-hidden className="size-4" />
      Back to the tournaments
    </Link>
  )
}
