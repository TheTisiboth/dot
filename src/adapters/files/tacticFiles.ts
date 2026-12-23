import { randomUUID } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { access, mkdir, readdir, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { type TacticFiles } from '#tactic/ports'

// What every browser shows, never one that runs scripts (SVG, HTML): the extension decides the type it is served with
const EXTENSIONS = new Map([['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/webp', 'webp'], ['image/gif', 'gif'], ['video/mp4', 'mp4'], ['video/webm', 'webm']])

class TooLarge extends Error {}

const upTo = (maxBytes: number) => {
  let bytes = 0
  return new Transform({
    transform(chunk: Uint8Array, _encoding, done) {
      bytes += chunk.byteLength
      if (bytes > maxBytes) done(new TooLarge())
      else done(null, chunk)
    }
  })
}

/** The uploads in `dir`, created by the first one: next to the database, so on its volume. */
export const tacticFiles = (dir: string, maxBytes: number): TacticFiles => ({
  dir,

  async save(body, contentType) {
    const extension = EXTENSIONS.get(contentType)
    if (extension === undefined) return { refused: 'type' }
    await mkdir(dir, { recursive: true })
    const file = `${randomUUID()}.${extension}`
    const path = join(dir, file)
    try {
      // Streamed: a video never sits whole in the Pi's memory
      await pipeline(Readable.fromWeb(body), upTo(maxBytes), createWriteStream(path))
      return { file }
    } catch (error) {
      await rm(path, { force: true })
      if (error instanceof TooLarge) return { refused: 'size' }
      throw error
    }
  },

  async have(files) {
    const found = await Promise.all(files.map(file => access(join(dir, file)).then(() => true, () => false)))
    return found.every(Boolean)
  },

  async removeUnused(used, before) {
    // No folder until the first upload
    const files = await readdir(dir).catch((error: NodeJS.ErrnoException) => { if (error.code === 'ENOENT') return []; throw error })
    const unused = files.filter(file => !used.includes(file))
    const old = await Promise.all(unused.map(async file => (await stat(join(dir, file))).mtime < before))
    const toRemove = unused.filter((_, index) => old[index])
    await Promise.all(toRemove.map(file => rm(join(dir, file), { force: true })))
    return toRemove.length
  }
})
