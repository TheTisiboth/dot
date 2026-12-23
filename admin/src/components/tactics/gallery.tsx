import { Play } from 'lucide-react'
import { type Ref, useRef, useState } from 'react'
import { ActionIcon } from '@/components/ui/actionIcon'
import { Button } from '@/components/ui/button'
import { Carousel } from '@/components/ui/carousel'
import { FullScreen } from '@/components/ui/fullScreen'
import { fileUrl, isVideo } from '@/upload'

interface Item { file: string; caption: string }

// A phone shows no picture of a video until a moment of it is asked for
const videoUrl = (file: string, seconds: number) => `${fileUrl(file)}#t=${seconds}`
// Past a title fading in
const STILL_SECONDS = 3
// Its first moment, for a phone
const START_SECONDS = 0.1

function Thumbnail({ file }: { file: string }) {
  if (!isVideo(file)) return <img src={fileUrl(file)} alt="" loading="lazy" className="size-full object-cover object-top" />
  return (
    <>
      <video src={videoUrl(file, STILL_SECONDS)} preload="metadata" muted playsInline tabIndex={-1} className="pointer-events-none size-full object-cover object-top" />
      <span className="absolute inset-0 m-auto grid size-7 place-items-center rounded-full bg-primary text-primary-foreground"><Play aria-hidden className="size-3.5 fill-current" /></span>
    </>
  )
}

/** `onOpen`: a click on it, a picture only, for a video has its own controls. */
function Large({ file, name, from = START_SECONDS, ref, onOpen }: { file: string; name: string; from?: number; ref?: Ref<HTMLVideoElement>; onOpen?: () => void }) {
  return isVideo(file)
    ? <video key={file} ref={ref} src={videoUrl(file, from)} controls playsInline preload="metadata" aria-label={name} className="size-full rounded-md object-contain" />
    : <img key={file} src={fileUrl(file)} alt={name} onClick={onOpen} className={`size-full rounded-md object-contain ${onOpen ? 'cursor-zoom-in' : ''}`} />
}

/** The pictures and videos of `title`: one large with its caption, or over the whole window, the others to pick from under it. */
export function Gallery({ title, items }: { title: string; items: Item[] }) {
  const [picked, setPicked] = useState(0)
  // One may be gone since it was picked
  const shown = picked < items.length ? picked : 0
  const { file, caption } = items[shown]
  const video = useRef<HTMLVideoElement>(null)
  /** Where the video goes on over the whole window, in seconds; undefined while that is closed. */
  const [openedAt, setOpenedAt] = useState<number>()
  const open = () => {
    video.current?.pause()
    setOpenedAt(video.current?.currentTime ?? 0)
  }
  const nameOf = (item: Item, index: number) => item.caption || `${title}, ${index + 1} of ${items.length}`
  return (
    <figure className="flex flex-col gap-3">
      <div className="relative h-80 rounded-md border border-border bg-card sm:h-[27rem]">
        <Large file={file} name={caption || title} ref={video} onOpen={open} />
        <div className="absolute top-2 right-2"><Button variant="outline" size="icon" onClick={open}><ActionIcon action="fullScreen" /></Button></div>
      </div>
      {openedAt !== undefined && (
        <FullScreen
          label={title}
          index={shown}
          count={items.length}
          caption={caption}
          onTurn={index => {
            setPicked(index)
            setOpenedAt(0)
          }}
          onClose={() => { setOpenedAt(undefined) }}
        >
          <Large file={file} name={caption || title} from={openedAt || undefined} />
        </FullScreen>
      )}
      {caption && <figcaption className="font-medium wrap-anywhere">{caption}</figcaption>}
      {items.length > 1 && (
        <Carousel label="Pictures and videos">
          {items.map((item, index) => (
            <li key={`${index} ${item.file}`}>
              <button
                type="button"
                aria-label={nameOf(item, index)}
                aria-pressed={index === shown}
                onClick={() => { setPicked(index) }}
                className="relative block h-16 w-full overflow-hidden rounded-md border border-border bg-card focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-pressed:outline-3 aria-pressed:outline-primary sm:h-20"
              >
                <Thumbnail file={item.file} />
              </button>
            </li>
          ))}
        </Carousel>
      )}
    </figure>
  )
}
