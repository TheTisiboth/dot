import { useLocation } from '@tanstack/react-router'
import { useState } from 'react'
import disc from '@/assets/disc.svg'
import dog from '@/assets/dog.png'
import gate from '@/assets/gate.svg'
import hedge from '@/assets/hedge.svg'
import kite from '@/assets/kite.svg'
import tram from '@/assets/tram.svg'
import waterTower from '@/assets/waterTower.svg'
import { Bubble } from '@/components/ui/bubble'

/** One per menu entry, in its order. */
const TRAM_STOPS = ['', 'trainings', 'attendance', 'quiz', 'requests', 'settings']

const FIRST_THROW_SECONDS = 0.6
const FLIGHT_SECONDS = 2
/** The dog moves this long before the disc leaves, or lands. */
const SWING_SECONDS = 0.4
const pauseSeconds = () => 10 + Math.random() * 30

/** The dog catches the disc and, a while later, throws it back: the end of a flight plans the next one, a tap on the dog starts it now. */
function DogAndDisc() {
  const [{ caught, pause, flying, taps }, setFlight] = useState({ caught: false, pause: FIRST_THROW_SECONDS, flying: false, taps: 0 })
  return (
    <>
      <img
        key={`dog ${taps}`}
        src={dog}
        alt=""
        onClick={() => { if (!flying) setFlight({ caught, pause: SWING_SECONDS, flying, taps: taps + 1 }) }}
        className={`pointer-events-auto absolute bottom-28 left-5 w-22 cursor-pointer motion-safe:transition-[rotate] motion-safe:hover:-rotate-6 ${caught ? 'motion-safe:animate-toss' : 'motion-safe:animate-catch'}`}
        style={{ animationDelay: `${(caught ? pause : pause + FLIGHT_SECONDS) - SWING_SECONDS}s` }}
      />
      <img
        key={`disc ${taps}`}
        src={disc}
        alt=""
        className={`absolute bottom-36 left-24 w-12 ${caught ? 'motion-safe:animate-fly-out' : 'motion-safe:animate-fly-in'}`}
        style={{ animationDelay: `${pause}s` }}
        onAnimationStart={() => { setFlight({ caught, pause, flying: true, taps }) }}
        onAnimationEnd={() => { setFlight({ caught: !caught, pause: pauseSeconds(), flying: false, taps }) }}
      />
    </>
  )
}

/** Sways in the wind, and loops when touched. */
function Kite() {
  const [looping, setLooping] = useState(false)
  const loop = () => { setLooping(true) }
  return (
    <img
      src={kite}
      alt=""
      onMouseEnter={loop}
      onClick={loop}
      onAnimationEnd={() => { setLooping(false) }}
      className={`pointer-events-auto absolute right-24 bottom-30 w-12 origin-bottom-right xl:right-3 xl:bottom-64 xl:w-14 ${looping ? 'motion-safe:animate-flip' : 'motion-safe:animate-sway'}`}
    />
  )
}

/** The scene of the team jersey, along the bottom of the window: the tram, in front of the page, drives to the stop of the open one, and further when tapped. */
export function Scene() {
  const stop = useLocation({ select: ({ pathname }) => TRAM_STOPS.indexOf(pathname.split('/')[1] ?? '') })
  const [rides, setRides] = useState(0)
  return (
    <div aria-hidden className="pointer-events-none">
      {/* Fixed only where the margins beside the page can hold it: narrower, it waits at the end of the page, never behind the content */}
      <div className="absolute inset-x-0 bottom-0 -z-10 h-64 overflow-x-clip xl:fixed">
        <img src={gate} alt="" className="absolute bottom-12 left-3 w-28" />
        <img src={waterTower} alt="" className="absolute right-4 bottom-12 h-40" />
        <div className="absolute inset-x-0 bottom-12 h-14 bg-size-[auto_100%] bg-repeat-x" style={{ backgroundImage: `url("${hedge}")` }} />
        <DogAndDisc />
        <Kite />
      </div>
      <div
        onClick={() => { setRides(rides + 1) }}
        className="pointer-events-auto fixed inset-x-0 bottom-0 z-10 h-14 cursor-pointer bg-size-[auto_100%] bg-repeat-x ease-in-out motion-safe:transition-[background-position] motion-safe:duration-1500"
        style={{ backgroundImage: `url("${tram}")`, backgroundPositionX: `${stop * -18 - rides * 40}rem` }}
      >
        {rides > 0 && <Bubble key={rides} text="Ding ding!" className="bottom-full left-1/2 -translate-x-1/2" />}
      </div>
    </div>
  )
}
