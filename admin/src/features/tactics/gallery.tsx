import { Maximize } from 'lucide-react'
import { useRef, useState } from 'react'
import { ActionIcon } from '@/components/ui/actions/actionIcon'
import { Button } from '@/components/ui/actions/button'
import { Carousel } from '@/components/ui/display/carousel'
import { FullScreen } from '@/components/ui/display/fullScreen'
import { LargeMedia, Thumbnail } from './media'

interface Item { file: string; caption: string }

/** All of them, small, to pick the one that is shown large. */
function Thumbnails({ title, items, shown, onPick }: { title: string; items: Item[]; shown: number; onPick: (index: number) => void }) {
  return (
    <Carousel label="Pictures and videos">
      {items.map(({ file, caption }, index) => (
        <li key={`${index} ${file}`}>
          <button
            type="button"
            aria-label={caption || `${title}, ${index + 1} of ${items.length}`}
            aria-pressed={index === shown}
            onClick={() => { onPick(index) }}
            className="relative block h-16 w-full overflow-hidden rounded-control border-2 border-ink bg-field aria-pressed:ring-3 aria-pressed:ring-tram sm:h-20"
          >
            <Thumbnail file={file} />
          </button>
        </li>
      ))}
    </Carousel>
  )
}

/** The pictures and videos of `title`: one large with its caption, or over the whole window, the others to pick from under it. */
export function Gallery({ title, items }: { title: string; items: Item[] }) {
  const [picked, setPicked] = useState(0)
  // One may be gone since it was picked
  const shown = picked < items.length ? picked : 0
  const { file, caption } = items[shown]
  const name = caption || title
  const videoRef = useRef<HTMLVideoElement>(null)
  /** Where the video goes on over the whole window, in seconds; undefined while that is closed. */
  const [openedAt, setOpenedAt] = useState<number>()
  const open = () => {
    videoRef.current?.pause()
    setOpenedAt(videoRef.current?.currentTime ?? 0)
  }
  const turn = (index: number) => {
    setPicked(index)
    setOpenedAt(0)
  }
  return (
    <figure className="flex flex-col gap-3">
      <div className="relative aspect-4/3 rounded-control bg-muted sm:aspect-auto sm:h-[27rem]">
        <LargeMedia file={file} name={name} ref={videoRef} onOpen={open} />
        <div className="absolute top-2 right-2"><Button variant="outline" size="icon" onClick={open}><ActionIcon icon={Maximize} label="Full screen" /></Button></div>
      </div>
      {openedAt !== undefined && (
        <FullScreen label={title} index={shown} count={items.length} caption={caption} onTurn={turn} onClose={() => { setOpenedAt(undefined) }}>
          <LargeMedia file={file} name={name} from={openedAt || undefined} />
        </FullScreen>
      )}
      {caption && <figcaption className="font-medium wrap-anywhere">{caption}</figcaption>}
      {items.length > 1 && <Thumbnails title={title} items={items} shown={shown} onPick={setPicked} />}
    </figure>
  )
}
