import { useState } from 'react'
import disc from '@/assets/disc.svg'
import dog from '@/assets/dog.svg'
import { Bubble } from '@/components/ui/bubble'

const FIRST_THROW_SECONDS = 0.6
const FLIGHT_SECONDS = 2
/** The dog moves this long before the disc leaves, or lands. */
const SWING_SECONDS = 0.4
const pauseSeconds = () => 10 + Math.random() * 30

/** The dog catches the disc and, a while later, throws it back: the end of a flight plans the next one, a tap on the dog starts it now, and makes it bark. */
export function DogAndDisc() {
  const [flight, setFlight] = useState({ caught: false, pause: FIRST_THROW_SECONDS, flying: false, taps: 0 })
  const { caught, pause, flying, taps } = flight
  const [barks, setBarks] = useState(0)
  return (
    <>
      <img
        key={`dog ${taps}`}
        src={dog}
        alt=""
        onClick={() => {
          setBarks(barks + 1)
          if (!flying) setFlight({ caught, pause: SWING_SECONDS, flying, taps: taps + 1 })
        }}
        className={`pointer-events-auto absolute bottom-28 left-5 w-22 cursor-pointer motion-safe:transition-[rotate] motion-safe:hover:-rotate-6 ${caught ? 'motion-safe:animate-toss' : 'motion-safe:animate-catch'}`}
        style={{ animationDelay: `${(caught ? pause : pause + FLIGHT_SECONDS) - SWING_SECONDS}s` }}
      />
      <img
        key={`disc ${taps}`}
        src={disc}
        alt=""
        className={`absolute bottom-36 left-24 w-16 ${caught ? 'motion-safe:animate-fly-out' : 'motion-safe:animate-fly-in'}`}
        style={{ animationDelay: `${pause}s` }}
        onAnimationStart={() => { setFlight({ caught, pause, flying: true, taps }) }}
        onAnimationEnd={() => { setFlight({ caught: !caught, pause: pauseSeconds(), flying: false, taps }) }}
      />
      {barks > 0 && <Bubble key={`bark ${barks}`} text="Wuff!" className="bottom-50 left-22" />}
    </>
  )
}
