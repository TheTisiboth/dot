import { Play } from 'lucide-react'
import { type Ref } from 'react'
import { fileUrl, isVideo, videoUrl } from './upload'

// Past a title fading in
const STILL_SECONDS = 3

/** A picture, or a still of a video, cut to fill its place. */
export function Thumbnail({ file }: { file: string }) {
  if (!isVideo(file)) return <img src={fileUrl(file)} alt="" loading="lazy" className="size-full object-cover object-top" />
  return (
    <>
      <video src={videoUrl(file, STILL_SECONDS)} preload="metadata" muted playsInline tabIndex={-1} className="pointer-events-none size-full object-cover object-top" />
      <span className="absolute inset-0 m-auto grid size-7 place-items-center rounded-full bg-primary text-primary-foreground"><Play aria-hidden className="size-3.5 fill-current" /></span>
    </>
  )
}

/** One to look at, a video `from` where it goes on. `onOpen`: a click on it, a picture only, for a video has its own controls. */
export function LargeMedia({ file, name, from, ref, onOpen }: { file: string; name: string; from?: number; ref?: Ref<HTMLVideoElement>; onOpen?: () => void }) {
  return isVideo(file)
    ? <video key={file} ref={ref} src={videoUrl(file, from)} controls playsInline preload="metadata" aria-label={name} className="size-full rounded-control object-contain" />
    : <img key={file} src={fileUrl(file)} alt={name} onClick={onOpen} className={`size-full rounded-control object-contain ${onOpen ? 'cursor-zoom-in' : ''}`} />
}
