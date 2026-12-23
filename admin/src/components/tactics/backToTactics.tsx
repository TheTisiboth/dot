import { Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'

export function BackToTactics() {
  return (
    <Link to="/tactics" className="flex items-center gap-2 self-start underline hover:no-underline">
      <ArrowLeft aria-hidden className="size-4" />
      Back to the tactics
    </Link>
  )
}
