/** Shown above its parent, a `group relative`, while that is hovered or focused. */
export function Tooltip({ children }: { children: string }) {
  return (
    <span className="pointer-events-none absolute bottom-full z-10 mb-1 rounded-md bg-primary px-2 py-1 text-xs whitespace-nowrap text-primary-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
      {children}
    </span>
  )
}
