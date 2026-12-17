import { announcementOf } from '#training/domain/attendanceHistory'
import { retentionCutoff } from '#training/domain/retention'
import { type AttendanceArchive, type AttendanceStore, type TrainingStore } from '#training/ports'
import { type ChatTarget } from '#shared/chat'
import { log } from '#shared/logger'

// Telegram slows down an account that reads too fast, without publishing its limit
export const READ_INTERVAL_MS = 1_000

interface BackfillDeps {
  teamChat: ChatTarget;
  retentionDays: number;
  attendance: Pick<AttendanceStore, 'withoutAnnouncement'>;
  posts: Pick<TrainingStore, 'recordSent'>;
  archive: AttendanceArchive;
}

/** How many trainings got their 👍, how many could not be read, and how many have no announcement left in the chat. */
interface Backfill { filled: number; failed: number; notFound: number }

export type AttendanceBackfill = (now: Date) => Promise<Backfill>

/**
 * Stores who gave 👍 to the announcements sent before the bot kept them, read back from the team
 * chat, within the retention. One that fails stays as it was, so the next run tries it again.
 */
export const attendanceBackfill = ({ teamChat, retentionDays, attendance, posts, archive }: BackfillDeps): AttendanceBackfill => async now => {
  const trainings = await attendance.withoutAnnouncement(teamChat, retentionCutoff(now, retentionDays))
  if (trainings.length === 0) return { filled: 0, failed: 0, notFound: 0 }

  const announcements = await archive.getAnnouncements(teamChat)
  const found = trainings.flatMap(trainingAt => {
    const announcement = announcementOf(trainingAt, announcements)
    return announcement ? [{ trainingAt, ...announcement }] : []
  })

  let filled = 0
  for (const [index, { trainingAt, messageId, sentAt, thumbsUp }] of found.entries()) {
    if (index > 0) await new Promise(resolve => { setTimeout(resolve, READ_INTERVAL_MS) })
    try {
      const actors = await archive.getThumbsUpActors(teamChat, messageId)
      // Stored, a partial list would say of those left out that they were not in
      if (actors.length < thumbsUp) throw new Error(`Telegram listed ${actors.length} of the ${thumbsUp} 👍`)
      await posts.recordSent(teamChat, { trainingAt, post: 'announcement', messageId, sentAt }, actors)
      filled++
    } catch (error) {
      log.error(`Backfilling the 👍 of announcement ${messageId}`, error)
    }
  }
  return { filled, failed: found.length - filled, notFound: trainings.length - found.length }
}
