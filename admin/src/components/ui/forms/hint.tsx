/** What helps to fill a field, under it; nothing without one. */
export function Hint({ children }: { children: string | undefined }) {
  return children && <span className="text-muted-foreground">{children}</span>
}
