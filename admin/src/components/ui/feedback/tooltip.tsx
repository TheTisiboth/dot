/** Shown above its parent, a `group relative`, while that is hovered or focused (on a touch screen, tapped); a line break in the text starts a new line. In a table on a phone, from its left edge on, so that the screen does not cut it. */
export function Tooltip({ children }: { children: string }) {
  return (
    <span className="pointer-events-none absolute bottom-full z-10 mb-1 max-sm:in-[td]:left-0 rounded-control bg-ink px-2 py-1 text-xs font-medium whitespace-pre text-primary-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 pointer-coarse:group-focus:opacity-100">
      {children}
    </span>
  )
}
