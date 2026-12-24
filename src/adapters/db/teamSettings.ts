import { type Database } from './database'
import { type TeamSettings, teamSettingsSchema } from '#config/teamSettings'

const SEASONS = ['winter', 'summer'] as const
const TEAM_ROW_ID = 1

const toRows = ({ attendance, seasons, trainingBreak, rulesQuiz, tournaments, tactics, llmEnabled, purge, sharedCalendarLink }: TeamSettings) => ({
  team: {
    id: TEAM_ROW_ID,
    trainingPostsEnabled: attendance.postsEnabled,
    reminderEnabled: attendance.reminderEnabled,
    reminderHoursBefore: attendance.reminderHoursBefore,
    cancelNoticeEnabled: attendance.cancelNoticeEnabled,
    cancelHoursBefore: attendance.cancelHoursBefore,
    trainerRequestEnabled: attendance.trainerRequestEnabled,
    breakFrom: trainingBreak?.from ?? null,
    breakTo: trainingBreak?.to ?? null,
    rulesQuizEnabled: rulesQuiz.enabled,
    rulesQuizMode: rulesQuiz.mode,
    rulesAnswerDelayMinutes: rulesQuiz.answerDelayMinutes,
    rulesSignalsEveryOther: rulesQuiz.signalsEveryOther,
    requestNoticesEnabled: rulesQuiz.requestNoticesEnabled,
    tournamentPostsEnabled: tournaments.postsEnabled,
    deadlineReminderEnabled: tournaments.deadlineReminderEnabled,
    deadlineReminderDays: tournaments.reminderDaysBefore,
    tacticPostsEnabled: tactics.postsEnabled,
    llmEnabled,
    trainingPurgeEnabled: purge.enabled,
    trainingRetentionDays: purge.retentionDays,
    sharedCalendarLink: sharedCalendarLink ?? null
  },
  seasons: SEASONS.map(season => {
    const { startDate, location, practices, minAttendance, keyRequestEnabled, throwingMinutesBefore } = seasons[season]
    return {
      season,
      startMonth: startDate.month,
      startDay: startDate.day,
      locationName: location.name,
      locationUrl: location.url ?? null,
      practices,
      minAttendance,
      keyRequestEnabled,
      throwingMinutesBefore
    }
  })
})

/** The stored settings, parsed once here (DOT-004); undefined while none are stored. Throws naming every invalid setting. */
const read = async (database: Database): Promise<TeamSettings | undefined> => {
  const [team, seasonRows] = await Promise.all([database.teamSetting.findUnique({ where: { id: TEAM_ROW_ID } }), database.seasonSetting.findMany()])
  const winter = seasonRows.find(({ season }) => season === 'winter')
  const summer = seasonRows.find(({ season }) => season === 'summer')
  if (!team || !winter || !summer) return undefined

  const season = (row: typeof winter) => ({
    startDate: { month: row.startMonth, day: row.startDay },
    location: { name: row.locationName, ...(row.locationUrl !== null && { url: row.locationUrl }) },
    practices: row.practices,
    minAttendance: row.minAttendance,
    keyRequestEnabled: row.keyRequestEnabled,
    throwingMinutesBefore: row.throwingMinutesBefore
  })
  const result = teamSettingsSchema.safeParse({
    attendance: {
      postsEnabled: team.trainingPostsEnabled,
      reminderEnabled: team.reminderEnabled,
      reminderHoursBefore: team.reminderHoursBefore,
      cancelNoticeEnabled: team.cancelNoticeEnabled,
      cancelHoursBefore: team.cancelHoursBefore,
      trainerRequestEnabled: team.trainerRequestEnabled
    },
    seasons: { winter: season(winter), summer: season(summer) },
    ...(team.breakFrom !== null && { trainingBreak: { from: team.breakFrom, to: team.breakTo } }),
    rulesQuiz: {
      enabled: team.rulesQuizEnabled,
      mode: team.rulesQuizMode,
      answerDelayMinutes: team.rulesAnswerDelayMinutes,
      signalsEveryOther: team.rulesSignalsEveryOther,
      requestNoticesEnabled: team.requestNoticesEnabled
    },
    tournaments: { postsEnabled: team.tournamentPostsEnabled, deadlineReminderEnabled: team.deadlineReminderEnabled, reminderDaysBefore: team.deadlineReminderDays },
    tactics: { postsEnabled: team.tacticPostsEnabled },
    llmEnabled: team.llmEnabled,
    purge: { enabled: team.trainingPurgeEnabled, retentionDays: team.trainingRetentionDays },
    ...(team.sharedCalendarLink !== null && { sharedCalendarLink: team.sharedCalendarLink })
  })
  if (result.success) return result.data
  const issues = result.error.issues.map(({ path, message }) => `${path.join('.')}: ${message}`)
  throw new Error(`Invalid team settings in the database: ${issues.join('; ')}`)
}

const write = async (database: Database, settings: TeamSettings): Promise<void> => {
  const { team, seasons } = toRows(settings)
  await database.$transaction([
    database.teamSetting.upsert({ where: { id: TEAM_ROW_ID }, create: team, update: team }),
    ...seasons.map(row => database.seasonSetting.upsert({ where: { season: row.season }, create: row, update: row }))
  ])
}

/**
 * The team settings, read once at start, then served from memory: the bot is their only writer
 * (DOT-014) and every write goes through `save`, so memory never lags the database.
 */
export const teamSettings = (database: Database) => {
  let current: TeamSettings | undefined

  return {
    /** Reads the stored settings; on an empty database, stores `seed` (the env values) first. */
    async load(seed: TeamSettings): Promise<void> {
      const stored = await read(database)
      if (!stored) await write(database, seed)
      current = stored ?? seed
    },

    current: (): TeamSettings => {
      if (!current) throw new Error('Team settings read before they were loaded')
      return current
    },

    /** Validates, stores, then serves `next`; an invalid one throws and changes nothing. */
    async save(next: TeamSettings): Promise<void> {
      const valid = teamSettingsSchema.parse(next)
      await write(database, valid)
      current = valid
    }
  }
}
