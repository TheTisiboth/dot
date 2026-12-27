import { useState } from 'react'
import { Fact, Facts } from '@/components/ui/display/facts'

// Above these, the notes would push the players off the screen
const LONG_NOTES = { characters: 600, lines: 8 }

/** More about a tournament, in the words of who added it, cut while long. */
export function Notes({ notes }: { notes: string }) {
  const [open, setOpen] = useState(false)
  const long = notes.length > LONG_NOTES.characters || notes.split('\n').length > LONG_NOTES.lines
  return (
    <Facts className="">
      <Fact label="More info">
        <p className={`wrap-anywhere whitespace-pre-line ${long && !open ? 'line-clamp-6' : ''}`}>{notes}</p>
        {long && <button type="button" aria-expanded={open} className="py-1 link" onClick={() => { setOpen(!open) }}>{open ? 'Show less' : 'Show more'}</button>}
      </Fact>
    </Facts>
  )
}
