import { type TacticDetails } from './tactic'
import { fileUrl } from './upload'

const LINE_UP = [[22, 18], [50, 14], [78, 18], [36, 34], [64, 34]]
const MARKS = [[27, 25], [50, 23], [73, 25], [41, 41], [59, 41]]

/** What stands for a tactic without a cover: a line-up, with who marks it for a defence. */
function DefaultCover({ side }: Pick<TacticDetails, 'side'>) {
  return (
    <svg aria-hidden viewBox="0 0 100 50" className="size-full overflow-visible bg-primary stroke-ink" strokeWidth={0.8}>
      <path d="M-50 7H150" className="stroke-white/50" />
      <path d="M-50 -50H150V7H-50Z" className="fill-white/10 stroke-none" />
      {LINE_UP.map(([x, y]) => <circle key={`${x} ${y}`} cx={x} cy={y} r={3} className={side === 'offence' ? 'fill-tram' : 'fill-field'} />)}
      {side === 'defence' && MARKS.map(([x, y]) => <circle key={`${x} ${y}`} cx={x} cy={y} r={3} className="fill-tram-red" />)}
    </svg>
  )
}

/** Its picture, cut to fill the space from the top, where a drawn field starts. */
export function TacticCover({ side, cover }: Pick<TacticDetails, 'side' | 'cover'>) {
  return cover === null ? <DefaultCover side={side} /> : <img src={fileUrl(cover)} alt="" loading="lazy" className="size-full bg-field object-cover object-top" />
}
