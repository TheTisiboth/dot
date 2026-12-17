import { z } from 'zod'
import { OWN_UID_PREFIX } from '#sharedCalendar/domain/event'
import { type SharedCalendar } from '#sharedCalendar/ports'

const TIMEOUT_MS = 10_000

// jCal (RFC 7265): a property is [name, parameters, type, value], a component [name, properties, components]
const property = z.tuple([z.string(), z.unknown(), z.string()], z.unknown())
const exported = z.tuple([z.literal('vcalendar'), z.unknown(), z.array(z.tuple([z.string(), z.array(property), z.unknown()]))])

interface NextcloudCalendarConfig {
  /** The calendar's CalDAV address, ending with a slash. */
  url: URL;
  user: string;
  password: string;
}

/** A Nextcloud calendar, written over CalDAV and read through Nextcloud's JSON export, which needs no XML. */
export const nextcloudCalendar = ({ url, user, password }: NextcloudCalendarConfig): SharedCalendar => {
  const authorization = `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`

  const call = async (method: string, path: string, { ics, accepted = [] }: { ics?: string; accepted?: number[] } = {}): Promise<Response> => {
    const response = await fetch(new URL(path, url), {
      method, body: ics, signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { authorization, ...ics !== undefined && { 'content-type': 'text/calendar; charset=utf-8' } }
    })
    if (!response.ok && !accepted.includes(response.status)) throw new Error(`Nextcloud answered ${response.status} to ${method} ${path}`)
    return response
  }

  return {
    async published(now) {
      // Without componentType, Nextcloud finds nothing after a start
      const response = await call('GET', `?export&accept=jcal&componentType=VEVENT&start=${Math.floor(now.getTime() / 1000)}`)
      const [,, components] = exported.parse(await response.json())
      return new Map(components.flatMap(([, properties]) => {
        const valueOf = (name: string) => properties.find(([key]) => key === name)?.[3]
        const uid = valueOf('uid')
        return typeof uid === 'string' && uid.startsWith(OWN_UID_PREFIX) ? [[uid, String(valueOf('x-dot-version'))] as const] : []
      }))
    },
    put: async (uid, ics) => { await call('PUT', `${uid}.ics`, { ics }) },
    remove: async uid => { await call('DELETE', `${uid}.ics`, { accepted: [404] }) }
  }
}
