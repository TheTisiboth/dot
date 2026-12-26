import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '../button'

/** Which of the `count` rows are shown, and the way to the pages before and after. */
export function Pagination({ page, pages, pageSize, count, noun, onPage }: { page: number; pages: number; pageSize: number; count: number; noun: string; onPage: (page: number) => void }) {
  return (
    <nav aria-label="Pages" className="flex items-center justify-end gap-2">
      <span className="mr-auto text-muted-foreground">{`${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, count)} of ${count} ${noun}`}</span>
      <Button variant="outline" size="icon" aria-label="Previous page" disabled={page === 1} onClick={() => { onPage(page - 1) }}><ChevronLeft aria-hidden className="size-4" /></Button>
      <span className="whitespace-nowrap">{`Page ${page} of ${pages}`}</span>
      <Button variant="outline" size="icon" aria-label="Next page" disabled={page === pages} onClick={() => { onPage(page + 1) }}><ChevronRight aria-hidden className="size-4" /></Button>
    </nav>
  )
}
