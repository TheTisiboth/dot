import { type Training } from '#training/domain/calendar'
import { POST_NAMES, type TrainingMessages } from './messages'
import * as templates from '#training/domain/templates'
import { type TrainingPost, skipReason } from '#training/domain/posts'
import { type AttendanceMonitor } from './attendance'
import type { BotConfig, Settings } from '#config/env'
import { errorMessage, log } from '#shared/logger'
import { formatClock } from '#shared/formatters'
import { type PartResult } from '#shared/report'
import { type Messenger, type TrainingStore } from '#training/ports'
import { recordSent } from './record'

export type AnnounceReport = Record<Extract<TrainingPost, 'announcement' | 'keyRequest' | 'trainerRequest'>, PartResult>

interface AnnouncerDeps {
  config: Pick<BotConfig, 'telegram'>;
  settings: Settings;
  messages: TrainingMessages;
  attendance: AttendanceMonitor;
  messenger: Messenger;
  store: Pick<TrainingStore, 'recordSent'>;
}

export type Announcer = ReturnType<typeof announcer>

/** The day-before posts: announcement, key and trainer requests. */
export const announcer = ({ config, settings, messages, attendance, messenger, store }: AnnouncerDeps) => {
  const { teamChat, trainerChat } = config.telegram
  const toTeam = messenger(teamChat)
  const toTrainers = messenger(trainerChat)

  /** Sends `post` unless `training` skips it. */
  const sendUnlessSkipped = async (post: TrainingPost, training: Training, send: () => Promise<void>): Promise<PartResult> => {
    const reason = skipReason(post, training, settings().enableTrainerMessages)
    if (reason) {
      log.scheduler(`⏭️  ${POST_NAMES[post]} skipped - ${reason}`)
      return { status: 'skipped', reason }
    }
    return await attempt(`Sending ${POST_NAMES[post].toLowerCase()}`, send)
  }

  const sendKeyRequest = (training: Training, now: Date): Promise<PartResult> => sendUnlessSkipped('keyRequest', training, async () => {
    const messageId = await toTeam.text(templates.keyRequest(training, now))
    log.scheduler('Key request sent to team')
    await recordSent(store, teamChat, { trainingAt: training.scheduledAt, post: 'keyRequest', messageId, sentAt: now })
  })

  const sendTrainerRequest = (training: Training, now: Date): Promise<PartResult> => sendUnlessSkipped('trainerRequest', training, async () => {
    const { html, template } = await messages.trainerRequest(training, now)
    const messageId = await toTrainers.text(html, { fallback: template })
    log.scheduler(`Trainer request sent - ${training.season} at ${training.location.name} (${formatClock(training.startsAt)})`)
    await recordSent(store, trainerChat, { trainingAt: training.scheduledAt, post: 'trainerRequest', messageId, sentAt: now })
  })

  /** The announcement alone, untracked: /send_to_team. Resolves to its message id. */
  const postAnnouncement = async (training: Training, now: Date): Promise<number> => {
    const { html, template } = await messages.announcement(training, now)
    const messageId = await toTeam.text(html, { fallback: template })
    await recordSent(store, teamChat, { trainingAt: training.scheduledAt, post: 'announcement', messageId, sentAt: now })
    return messageId
  }

  /** Key and trainer requests wait for the announcement, so a retry never posts them twice. */
  const announce = async (training: Training, now: Date): Promise<AnnounceReport> => {
    const reason = skipReason('announcement', training, settings().enableTrainerMessages)
    if (reason) return nothingSent(reason)

    const announcement = await attempt('Sending announcement', async () => {
      attendance.track(training, await postAnnouncement(training, now), now)

      log.scheduler(`Announcement sent to team - ${training.season} at ${training.location.name} (${formatClock(training.startsAt)})`)
    })

    if (announcement.status === 'failed') return announcementFailed(announcement)

    return {
      announcement,
      keyRequest: await sendKeyRequest(training, now),
      trainerRequest: await sendTrainerRequest(training, now)
    }
  }

  let lastRun: Promise<unknown> = Promise.resolve()

  /** `announce`, unless the team already got the announcement of `training`. One at a time: of two clicks, or a click during the automatic run, the later finds it announced. */
  const announceOnce = (training: Training, now: Date): Promise<AnnounceReport> => {
    const run = lastRun.then(async () => {
      try {
        const announcementId = await attendance.announcementSent(training)
        if (announcementId === undefined) return await announce(training, now)
        // /send_to_team posts without arming them
        attendance.armUnlessArmed(training, now)
        return nothingSent('already announced')
      } catch (error) {
        log.error('Looking for the announcement before sending it', error)
        return announcementFailed({ status: 'failed', error: errorMessage(error) })
      }
    })
    lastRun = run
    return run
  }

  return { announce, announceOnce, postAnnouncement }
}

const nothingSent = (reason: string): AnnounceReport => {
  log.scheduler(`⏭️  Nothing sent to team or trainers - ${reason}`)
  const skipped: PartResult = { status: 'skipped', reason }
  return { announcement: skipped, keyRequest: skipped, trainerRequest: skipped }
}

const announcementFailed = (announcement: PartResult): AnnounceReport => {
  const notSent: PartResult = { status: 'skipped', reason: 'announcement failed' }
  return { announcement, keyRequest: notSent, trainerRequest: notSent }
}

/** Each part fails on its own: one lost message never keeps the next from going out. */
const attempt = async (context: string, send: () => Promise<void>): Promise<PartResult> => {
  try {
    await send()
    return { status: 'sent' }
  } catch (error) {
    log.error(context, error)
    return { status: 'failed', error: errorMessage(error) }
  }
}
