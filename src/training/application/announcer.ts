import { type Training } from '#training/domain/season'
import { type TrainingMessages } from './messages'
import * as templates from '#training/domain/templates'
import { skipReason } from '#training/domain/skips'
import { type AttendanceMonitor } from './attendance'
import type { BotConfig } from '#config/env'
import { errorMessage, log } from '#shared/logger'
import { formatClock } from '#shared/formatters'
import { type PartResult } from '#shared/report'
import { type Messenger } from '#training/ports'

export const PART_NAMES = {
  announcement: 'Announcement',
  keyRequest: 'Key request',
  trainerRequest: 'Trainer request'
} as const

export type AnnounceReport = Record<keyof typeof PART_NAMES, PartResult>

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

  const sendKeyRequest = async (training: Training): Promise<PartResult> => {
    const reason = skipReason('keyRequest', training, enableTrainerMessages)
    if (reason) {
      log.scheduler(`⏭️  Key request skipped - ${reason}`)
      return { status: 'skipped', reason }
    }

    return await attempt('Sending key request', async () => {
      await toTeam.text(templates.keyRequest())
      log.scheduler('Key request sent to team')
    })
  }

  const sendTrainerRequest = async (training: Training): Promise<PartResult> => {
    const reason = skipReason('trainerRequest', training, enableTrainerMessages)
    if (reason) {
      log.scheduler(`⏭️  Trainer request skipped - ${reason}`)
      return { status: 'skipped', reason }
    }

    return await attempt('Sending trainer request', async () => {
      const trainerRequest = await messages.trainerRequest(training)
      await toTrainers.text(trainerRequest, { fallback: () => templates.trainerRequest(training) })

      log.scheduler(`Trainer request sent - ${training.season} at ${training.location.name} (${formatClock(training.startsAt)})`)
    })
  }

  /** The announcement alone, untracked: /send_to_team. Resolves to its message id. */
  const postAnnouncement = async (training: Training): Promise<number> =>
    await toTeam.text(await messages.announcement(training), { fallback: () => templates.announcement(training) })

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
