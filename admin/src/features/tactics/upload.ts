import { UPLOAD_MAX_MB } from '#contract'

/** Uploads a picture or video for a tactic. Resolves to the name the server keeps it under; rejects with why not, in words to show. */
export const uploadFile = async (file: File): Promise<string> => {
  // Said before sending: a server that refuses midway may only look like a lost connection
  if (file.size > UPLOAD_MAX_MB * 1024 * 1024) throw new Error(`${file.name} is too big: at most ${UPLOAD_MAX_MB} MB.`)
  const response = await fetch('/files', { method: 'POST', headers: { 'Content-Type': file.type }, body: file })
  const answer = await response.text()
  if (!response.ok) throw new Error(`${file.name}: ${answer}`)
  return answer
}

/** Where an upload is served. */
export const fileUrl = (file: string): string => `/files/${file}`

// Its first moment: a phone shows no picture of a video until a moment of it is asked for
const START_SECONDS = 0.1

/** A video, from `seconds` on. */
export const videoUrl = (file: string, seconds = START_SECONDS): string => `${fileUrl(file)}#t=${seconds}`

export const isVideo = (file: string): boolean => /\.(mp4|webm)$/.test(file)
