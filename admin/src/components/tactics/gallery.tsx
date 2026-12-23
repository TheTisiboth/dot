import { Play } from 'lucide-react'
import { useState } from 'react'
import { Carousel } from '@/components/ui/carousel'
import { fileUrl, isVideo } from '@/upload'

interface Item { file: string; caption: string }

// A phone shows no picture of a video until a moment of it is asked for
const videoUrl = (file: string, seconds: number) => `${fileUrl(file)}#t=${seconds}`
// Past a title fading in
const STILL_SECONDS = 3

function Thumbnail({ file }: { file: string }) {
  if (!isVideo(file)) return <img src={fileUrl(file)} alt="" loading="lazy" className="size-full object-cover object-top" />
  return (
    <>
      <video src={videoUrl(file, STILL_SECONDS)} preload="metadata" muted playsInline tabIndex={-1} className="pointer-events-none size-full object-cover object-top" />
      <span className="absolute inset-0 m-auto grid size-7 place-items-center rounded-full bg-primary text-primary-foreground"><Play aria-hidden className="size-3.5 fill-current" /></span>
    </>
  )
}

/** The pictures and videos of `title`: one large with its caption, the others to pick from under it. */
export function Gallery({ title, items }: { title: string; items: Item[] }) {
  const [picked, setPicked] = useState(0)
  // One may be gone since it was picked
  const { file, caption } = items[picked] ?? items[0]
  const nameOf = (item: Item, index: number) => item.caption || `${title}, ${index + 1} of ${items.length}`
  return (
    <figure className="flex flex-col gap-3">
      <div className="h-80 overflow-hidden rounded-md border border-border bg-card sm:h-[27rem]">
        {isVideo(file)
          ? <video key={file} src={videoUrl(file, 0.1)} controls playsInline preload="metadata" aria-label={caption || title} className="size-full object-contain" />
          : <img key={file} src={fileUrl(file)} alt={caption || title} className="size-full object-contain" />}
      </div>
      {caption && <figcaption className="font-medium wrap-anywhere">{caption}</figcaption>}
      {items.length > 1 && (
        <Carousel label="Pictures and videos">
          {items.map((item, index) => (
            <li key={`${index} ${item.file}`}>
              <button
                type="button"
                aria-label={nameOf(item, index)}
                aria-pressed={item === (items[picked] ?? items[0])}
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
