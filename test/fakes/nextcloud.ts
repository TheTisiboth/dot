import { once } from 'node:events'
import { createServer } from 'node:http'
import { type AddressInfo } from 'node:net'
import { text } from 'node:stream/consumers'

const CALENDAR = '/remote.php/dav/calendars/dot/team/'

const propertiesOf = (ics: string) => {
  const lines = ics.split('\r\n')
  return lines.slice(lines.indexOf('BEGIN:VEVENT') + 1, lines.indexOf('END:VEVENT')).map(line => {
    const [, name, value] = /^([A-Z-]+)[^:]*:(.*)$/.exec(line) ?? []
    return { name, value }
  })
}

/** 20270609T173000Z, or 20270609 for whole days. */
const timeOf = (value: string) => Date.parse(value.replace(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)Z)?$/, (_, y, m, d, hh = '00', mm = '00', ss = '00') => `${y}-${m}-${d}T${hh}:${mm}:${ss}Z`))

/** A Nextcloud server holding one calendar, on a free local port: CalDAV writes, JSON export of what ends after `start`. */
export const fakeNextcloud = async () => {
  const files = new Map<string, string>()
  const writes: string[] = []
  const credentials = new Set<string | undefined>()
  let status = 200
  const event = (file: string) => Object.fromEntries(propertiesOf(files.get(file) ?? '').map(({ name, value }) => [name, value]))

  const server = createServer((req, res) => {
    void (async () => {
      credentials.add(req.headers.authorization)
      const { pathname, searchParams } = new URL(req.url ?? '', 'http://localhost')
      const file = pathname.slice(CALENDAR.length)
      const body = await text(req)
      if (status !== 200) { res.writeHead(status).end(); return }
      if (req.method === 'GET') {
        const start = Number(searchParams.get('start')) * 1000
        const components = [...files.keys()].filter(name => timeOf(event(name).DTEND) > start)
          .map(name => ['vevent', propertiesOf(files.get(name) ?? '').map(({ name: key, value }) => [key.toLowerCase(), {}, 'text', value]), []])
        res.end(JSON.stringify(['vcalendar', [], components]))
        return
      }
      writes.push(`${req.method} ${file}`)
      if (req.method === 'PUT') { files.set(file, body); res.writeHead(201).end(); return }
      res.writeHead(files.delete(file) ? 204 : 404).end()
    })()
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return {
    url: new URL(`http://127.0.0.1:${(server.address() as AddressInfo).port}${CALENDAR}`),
    files, credentials, event,
    answerWith: (code: number) => { status = code },
    /** The writes since the last call. */
    written: () => writes.splice(0).sort(),
    close: () => { server.closeAllConnections(); server.close() }
  }
}
