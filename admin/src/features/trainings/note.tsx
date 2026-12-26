/** What a trainer wrote about a training, after what it is: "Reason: hall closed". */
export function Note({ label, text }: { label: string; text: string }) {
  return (
    <>
      <span className="text-muted-foreground">{`${label}:`}</span>
      {' '}
      {text}
    </>
  )
}
