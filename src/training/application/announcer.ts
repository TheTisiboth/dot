import { type Training } from '#training/domain/calendar'
import { POST_NAMES, type TrainingMessages } from '#training/application/messages'
import * as templates from '#training/domain/templates'
import { POSTS_OFF, type TrainingPost, skipReason } from '#training/domain/posts'
import { type AttendanceMonitor } from '#training/application/attendance'
import type { BotConfig, Settings } from '#config/env'
import { errorMessage, log } from '#shared/logger'
import { formatClock } from '#shared/formatters'
import { type PartResult } from '#shared/report'
import { type Messenger, type TrainingStore } from '#training/ports'
import { recordSent } from '#training/application/record'

export type AnnounceReport = Record<Extract<TrainingPost, 'announcement' | 'keyRequest' | 'trainerRequest'>, PartResult>

interface AnnouncerDeps {
  config: Pick<BotConfig, 'telegram'>;
  settings: Settings;
  messages: TrainingMessages;
  attendance: AttendanceMonitor;
  messenger: Messenger;
  store: Pick<TrainingStore, 'recordSent' | 'hasSent'>;
}

export type Announcer = ReturnType<typeof announcer>

/** The day-before posts: announcement, key and trainer requests. */
export const announcer = ({ config, settings, messages, attendance, messenger, store }: AnnouncerDeps) => {
  const { teamChat, trainerChat } = config.telegram
  const toTeam = messenger(teamChat)
  const toTrainers = messenger(trainerChat)

  /** Sends `post` unless `training` skips it. */
  const sendUnlessSkipped = async (post: TrainingPost, training: Training, send: () => Promise<void>): Promise<PartResult> => {
    const reason = skipReason(post, training, settings().attendance)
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

  /** A request of a training already announced, unless its row says it went out: the process may have died between both. */
  const requestOnce = async (post: 'keyRequest' | 'trainerRequest', training: Training, now: Date): Promise<PartResult> => {
    const [chat, send] = post === 'keyRequest' ? [teamChat, sendKeyRequest] : [trainerChat, sendTrainerRequest]
    try {
      if (!await store.hasSent(chat, training.scheduledAt, post)) return await send(training, now)
    } catch (error) {
      log.error(`Looking for the ${POST_NAMES[post].toLowerCase()} before sending it`, error)
      return { status: 'failed', error: errorMessage(error) }
    }
    log.scheduler(`⏭️  ${POST_NAMES[post]} already sent`)
    return { status: 'skipped', reason: 'already sent' }
  }

  /** The announcement alone, untracked: /send_to_team. Resolves to its message id. */
  const postAnnouncement = async (training: Training, now: Date): Promise<number> => {
    const { html, template } = await messages.announcement(training, now)
    const messageId = await toTeam.text(html, { fallback: template })
    await recordSent(store, teamChat, { trainingAt: training.scheduledAt, post: 'announcement', messageId, sentAt: now })
    return messageId
  }

  /** Key and trainer requests wait for the announcement, so a retry never posts them twice. */
  const announce = async (training: Training, now: Date): Promise<AnnounceReport> => {
    const reason = skipReason('announcement', training, settings().attendance)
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

  /** `announce`, unless the team already got the announcement of `training`: then `whenAnnounced`. One at a time: of two clicks, or a click during the automatic run, the later finds it announced. */
  const once = (training: Training, now: Date, whenAnnounced: () => Promise<AnnounceReport>): Promise<AnnounceReport> => {
    const run = lastRun.then(async (): Promise<AnnounceReport> => {
      try {
        const announcementId = await attendance.announcementSent(training)
        if (announcementId === undefined) return await announce(training, now)
        // /send_to_team posts without arming them
        attendance.armUnlessArmed(training, now)
        return await whenAnnounced()
      } catch (error) {
        log.error('Looking for the announcement before sending it', error)
        return announcementFailed({ status: 'failed', error: errorMessage(error) })
      }
    })
    lastRun = run
    return run
  }

  /** The panel's Announce: nothing if the training is announced already. */
  const announceOnce = (training: Training, now: Date): Promise<AnnounceReport> =>
    once(training, now, async () => nothingSent('already announced'))

  /** The day-before run, on time or caught up: the announcement, else the requests that did not go out yet; nothing with the training posts off. */
  const announceDayBefore = async (training: Training, now: Date): Promise<AnnounceReport> => {
    if (!settings().attendance.postsEnabled) return nothingSent(POSTS_OFF)
    return await once(training, now, async () => {
      log.scheduler('⏭️  Announcement already sent')
      return {
        announcement: { status: 'skipped', reason: 'already announced' },
        keyRequest: await requestOnce('keyRequest', training, now),
        trainerRequest: await requestOnce('trainerRequest', training, now)
      }
    })
  }

  return { announce, announceOnce, announceDayBefore, postAnnouncement }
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
