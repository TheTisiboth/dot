import { useLocation } from '@tanstack/react-router'
import { useState } from 'react'
import gate from '@/assets/gate.svg'
import hedge from '@/assets/hedge.svg'
import tram from '@/assets/tram.svg'
import waterTower from '@/assets/waterTower.svg'
import { Bubble } from '@/components/ui/bubble'
import { DogAndDisc } from './dogAndDisc'
import { Kite } from './kite'
import { MENU } from './menu'

/** In front of the page, it drives to the stop of the open one, and further when tapped. */
function Tram() {
  const stop = useLocation({ select: ({ pathname }) => MENU.findIndex(({ to }) => to.split('/')[1] === pathname.split('/')[1]) })
  const [rides, setRides] = useState(0)
  return (
    <div
      onClick={() => { setRides(rides + 1) }}
      className="pointer-events-auto fixed inset-x-0 bottom-0 z-10 h-14 cursor-pointer bg-size-[auto_100%] bg-repeat-x ease-in-out motion-safe:transition-[background-position] motion-safe:duration-1500"
      style={{ backgroundImage: `url("${tram}")`, backgroundPositionX: `${stop * -18 - rides * 40}rem` }}
    >
      {rides > 0 && <Bubble key={rides} text="Ding ding!" className="bottom-full left-1/2 -translate-x-1/2" />}
    </div>
  )
}

/** The scene of the team jersey, along the bottom of the window. */
export function Scene() {
  return (
    <div aria-hidden className="pointer-events-none">
      {/* At the end of the page, never behind the content, which stands on the same green */}
      <div className="absolute inset-x-0 bottom-0 -z-10 h-64 overflow-x-clip">
        <img src={gate} alt="" className="absolute bottom-12 left-3 w-28" />
        <img src={waterTower} alt="" className="absolute right-4 bottom-12 h-40" />
        <div className="absolute inset-x-0 bottom-12 h-14 bg-size-[auto_100%] bg-repeat-x" style={{ backgroundImage: `url("${hedge}")` }} />
        <DogAndDisc />
        <Kite />
      </div>
      <Tram />
    </div>
  )
}
