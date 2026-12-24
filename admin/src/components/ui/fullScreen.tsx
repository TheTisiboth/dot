import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { type ReactNode } from 'react'
import { Button } from './button'

// Opened twice in development: StrictMode attaches each ref again
const show = (dialog: HTMLDialogElement | null) => {
  if (!dialog || dialog.open) return
  dialog.showModal()
  // Not its first button: a key pressed too soon would close it
  dialog.focus()
}

const BUTTON = 'size-11 bg-white/15 hover:bg-white/30'
// Under a thumb on a phone, beside the picture from there on
const ARROW_PLACE = 'absolute bottom-3 sm:bottom-1/2 sm:translate-y-1/2'

/**
 * One of `count` things over the whole window, for as long as it is rendered; `index` counts from 0.
 * The arrows, on screen or on the keyboard, go round past either end; Escape closes it, and the focus goes back to where it was.
 */
export function FullScreen({ label, index, count, caption, onTurn, onClose, children }: { label: string; index: number; count: number; caption?: string; onTurn: (index: number) => void; onClose: () => void; children: ReactNode }) {
  const turn = (by: 1 | -1) => { onTurn((index + by + count) % count) }
  return (
    <dialog
      ref={show}
      tabIndex={-1}
      aria-label={label}
      onClose={onClose}
      onKeyDown={({ key, target }) => {
        // On a video, they go back and forward in it
        if (count === 1 || target instanceof HTMLVideoElement) return
        if (key === 'ArrowLeft') turn(-1)
        if (key === 'ArrowRight') turn(1)
      }}
      className="fixed inset-0 m-0 size-full max-h-none max-w-none flex-col overflow-hidden bg-foreground text-primary-foreground [--ring:var(--tram)] outline-none open:flex"
    >
      <div className="flex shrink-0 items-center justify-between p-3 text-sm">
        <span>{count > 1 && `${index + 1} of ${count}`}</span>
        <Button variant="ghost" size="icon" aria-label="Close" className={BUTTON} onClick={({ currentTarget }) => { currentTarget.closest('dialog')?.close() }}><X aria-hidden className="size-5" /></Button>
      </div>
      <div className="min-h-0 flex-1 sm:px-18">{children}</div>
      <p aria-live="polite" className="flex min-h-17 shrink-0 items-center justify-center px-18 py-3 text-center text-sm font-medium wrap-anywhere">{caption}</p>
      {count > 1 && (
        <>
          <div className={`${ARROW_PLACE} left-3`}><Button variant="ghost" size="icon" aria-label="Previous" className={BUTTON} onClick={() => { turn(-1) }}><ChevronLeft aria-hidden className="size-6" /></Button></div>
          <div className={`${ARROW_PLACE} right-3`}><Button variant="ghost" size="icon" aria-label="Next" className={BUTTON} onClick={() => { turn(1) }}><ChevronRight aria-hidden className="size-6" /></Button></div>
        </>
      )}
    </dialog>
  )
}
