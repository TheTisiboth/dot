import { type Training } from '#training/domain/calendar'
import { POST_NAMES, type TrainingMessages } from './messages'
import * as templates from '#training/domain/templates'
import { type TrainingPost, skipReason } from '#training/domain/posts'
import { type AttendanceMonitor } from './attendance'
import type { BotConfig } from '#config/env'
import { errorMessage, log } from '#shared/logger'
import { formatClock } from '#shared/formatters'
import { type PartResult } from '#shared/report'
import { type Messenger } from '#training/ports'

export type AnnounceReport = Record<Extract<TrainingPost, 'announcement' | 'keyRequest' | 'trainerRequest'>, PartResult>

interface AnnouncerDeps {
  config: Pick<BotConfig, 'telegram'>;
  messages: TrainingMessages;
  attendance: AttendanceMonitor;
  messenger: Messenger;
}

export type Announcer = ReturnType<typeof announcer>

/** The day-before posts: announcement, key and trainer requests. */
export const announcer = ({ config, messages, attendance, messenger }: AnnouncerDeps) => {
  const toTeam = messenger(config.telegram.teamChat)
  const toTrainers = messenger(config.telegram.trainerChat)
  const { enableTrainerMessages } = config.telegram

  /** Sends `post` unless `training` skips it. */
  const sendUnlessSkipped = async (post: TrainingPost, training: Training, send: () => Promise<void>): Promise<PartResult> => {
    const reason = skipReason(post, training, enableTrainerMessages)
    if (reason) {
      log.scheduler(`⏭️  ${POST_NAMES[post]} skipped - ${reason}`)
      return { status: 'skipped', reason }
    }
    return await attempt(`Sending ${POST_NAMES[post].toLowerCase()}`, send)
  }

  const sendKeyRequest = (training: Training): Promise<PartResult> => sendUnlessSkipped('keyRequest', training, async () => {
    await toTeam.text(templates.keyRequest())
    log.scheduler('Key request sent to team')
  })

  const sendTrainerRequest = (training: Training): Promise<PartResult> => sendUnlessSkipped('trainerRequest', training, async () => {
    const { html, template } = await messages.trainerRequest(training)
    await toTrainers.text(html, { fallback: template })
    log.scheduler(`Trainer request sent - ${training.season} at ${training.location.name} (${formatClock(training.startsAt)})`)
  })

  /** The announcement alone, untracked: /send_to_team. Resolves to its message id. */
  const postAnnouncement = async (training: Training): Promise<number> => {
    const { html, template } = await messages.announcement(training)
    return await toTeam.text(html, { fallback: template })
  }

  /** Key and trainer requests wait for the announcement, so a retry never posts them twice. */
  const announce = async (training: Training, now: Date): Promise<AnnounceReport> => {
    const reason = skipReason('announcement', training, enableTrainerMessages)
    if (reason) {
      log.scheduler(`⏭️  Nothing sent to team or trainers - ${reason}`)
      const skipped: PartResult = { status: 'skipped', reason }
      return { announcement: skipped, keyRequest: skipped, trainerRequest: skipped }
    }

    const announcement = await attempt('Sending announcement', async () => {
      attendance.track(training, await postAnnouncement(training), now)

      log.scheduler(`Announcement sent to team - ${training.season} at ${training.location.name} (${formatClock(training.startsAt)})`)
    })

    if (announcement.status === 'failed') {
      const notSent: PartResult = { status: 'skipped', reason: 'announcement failed' }
      return { announcement, keyRequest: notSent, trainerRequest: notSent }
    }

    return {
      announcement,
      keyRequest: await sendKeyRequest(training),
      trainerRequest: await sendTrainerRequest(training)
    }
  }

  return { announce, postAnnouncement }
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
