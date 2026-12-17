import type { Server } from 'node:http'
import type { Bot } from 'grammy'
import type { Ollama } from 'ollama'
import type { BotConfig, Settings } from './config/env'
import { trainingCalendar } from './training/domain/calendar'
import { llmWriter } from './adapters/ollama/llmWriter'
import { trainingMessages } from './training/application/messages'
import { type MtprotoClient, MtprotoConnection } from './adapters/mtproto/client'
import { History } from './adapters/mtproto/history'
import { attendanceArchive } from './adapters/mtproto/attendanceArchive'
import { quizArchive } from './adapters/mtproto/quizArchive'
import { senderFor } from './adapters/telegram/sender'
import { timer } from './adapters/scheduler/timer'
import { AttendanceMonitor } from './training/application/attendance'
import { announcer } from './training/application/announcer'
import { type Schedule, startSchedule } from './adapters/scheduler/schedule'
import { RulesQuizService } from './quiz/application/service'
import { quizPublisher } from './quiz/application/publisher'
import { type NextTraining } from './quiz/ports'
import { importQuizHistory } from './quiz/application/importHistory'
import { purgeExpiredTrainings } from './training/application/purge'
import { PROBE_TIMEOUT_MS, checkDependencies, startHealthServer } from './adapters/http/server'
import { linkCards } from './adapters/http/linkCards'
import { staticFiles } from './adapters/http/staticFiles'
import { publishCommandMenus, routeCommands } from './adapters/commands/registry'
import { allCommands } from './adapters/commands'
import { EMOJIS } from './shared/emojis'
import { withTimeout } from './shared/async'
import { log } from './shared/logger'
import { pollingOutageLogger } from './adapters/telegram/pollingOutageLogger'
import { routeReactions } from './adapters/telegram/reactions'
import { routePolls, votesReader } from './adapters/telegram/polls'
import { recordReaction } from './training/application/reactions'
import { recordVotes } from './quiz/application/votes'
import { votesRecovery } from './quiz/application/recoverVotes'
import { type Database, pingDatabase } from './adapters/db/database'
import { quizBank } from './adapters/db/quizBank'
import { quizChanges } from './adapters/db/quizChanges'
import { quizFlags } from './adapters/db/quizFlags'
import { quizPosts } from './adapters/db/quizPosts'
import { sentPosts } from './adapters/db/sentPosts'
import { teamSettings } from './adapters/db/teamSettings'
import { trainingOverrides as overrideRows } from './adapters/db/trainingOverrides'
import { extraTrainings as extraRows } from './adapters/db/extraTrainings'
import { settingsConflict, trainingOverrides } from './training/application/overrides'
import { extraTrainings } from './training/application/extraTrainings'
import { attendanceYear, recordAttendance } from './training/application/attendanceHistory'
import { attendanceBackfill } from './training/application/backfillAttendance'
import { quizCatalog } from './quiz/application/catalog'
import { quizEdits } from './quiz/application/edits'
import { flagButtons, quizFlagButtons } from './adapters/commands/quizFlags'
import { requestNotices } from './adapters/commands/quizRequests'
import { trainingEvents, trainingState, trainingStatus, trainingsAhead, trainingsOfMonth } from './training/application/status'
import { attendanceHistory } from './adapters/db/attendanceHistory'
import { panelAccess } from './panel/application/access'
import { updateSettings } from './panel/application/settings'
import { sessions } from './adapters/db/sessions'
import { auditLog } from './adapters/db/auditLog'
import { tournamentRows } from './adapters/db/tournaments'
import { tournaments } from './tournament/application/tournaments'
import { nextcloudCalendar } from './adapters/caldav/nextcloudCalendar'
import { calendarSync } from './sharedCalendar/application/sync'
import { chatMembership } from './adapters/telegram/membership'
import { telegramLogin } from './adapters/oidc/telegramLogin'
import { panelRoutes } from './adapters/api/http'

// Below Docker's 10s stop grace period, so the bot exits on its own before being killed
export const SHUTDOWN_DEADLINE_MS = 5_000
// Listing replaces Telegram's default, which leaves reactions out: every type handled must be here
const ALLOWED_UPDATES = ['message', 'callback_query', 'message_reaction', 'poll'] as const

/** The outside world the app talks to, built by the entry point. */
export interface Clients {
  bot: Bot;
  mtproto: MtprotoClient;
  ollama: Ollama | null;
  database: Database;
}

export interface App {
  /** Starts every service; resolves once polling runs, rejects when the database cannot be read. `onPollingStopped` is called when polling gives up. */
  start: (onPollingStopped: (error: unknown) => void) => Promise<void>;
  stop: () => Promise<void>;
}

// The panel's build (admin/), relative to the working directory: the repo locally, /app in the image
const PANEL_DIST_DIR = 'admin/dist'
// The quiz photos, which the panel shows too
const ASSETS_DIR = 'assets'

/** Builds and wires every service; nothing talks to the outside until `start`. */
export const buildApp = (config: BotConfig, { bot, mtproto: mtprotoClient, ollama, database }: Clients, healthPort: number, version: string): App => {
  bot.api.config.use(pollingOutageLogger())
  // grammY awaits each update before the next: not awaiting keeps a slow command (LLM) from holding up the others
  bot.use((_ctx, next) => {
    next().catch((error: unknown) => { log.error('Bot error', error) })
  })
  const settingsStore = teamSettings(database)
  const settings: Settings = settingsStore.current
  const overrideStore = overrideRows(database)
  const extraStore = extraRows(database)
  const calendar = trainingCalendar(settings, overrideStore.all, extraStore.all)
  const llm = llmWriter(config.ollama, ollama, () => settings().llmEnabled)
  const messages = trainingMessages(llm)
  const mtproto = new MtprotoConnection(mtprotoClient)
  const history = new History(bot.api, mtproto)
  const { teamChat, trainerChat, adminChatId } = config.telegram
  const messenger = senderFor(bot.api)
  const toAdmins = (text: string) => messenger({ chatId: adminChatId }).plain(text)
  const flags = quizFlags(database)
  const publisher = quizPublisher(messenger, flagButtons)
  const nextTraining: NextTraining = { mode: () => calendar.nextTraining(new Date()).season === 'winter' ? 'indoor' : 'outdoor' }
  const bank = quizBank(database)
  const storedQuizzes = quizPosts(database)
  const storedPosts = sentPosts(database)
  const attendanceRecords = attendanceHistory(database)
  const archive = attendanceArchive(history)
  const audit = auditLog(database)
  const rulesQuiz = new RulesQuizService({ chat: config.rulesChat, settings, publisher, nextTraining, history: storedQuizzes, timer, bank, store: storedQuizzes })
  const attendance = new AttendanceMonitor({ config, settings, calendar, messages, messenger, timer, store: storedPosts, history: storedPosts })
  const trainingAnnouncer = announcer({ config, settings, messages, attendance, messenger, store: storedPosts })
  const overrides = trainingOverrides({ config, calendar, store: overrideStore, attendance, messenger })
  const recordStartedTrainings = recordAttendance({ config, calendar, overrides: overrideStore, store: attendanceRecords, archive })
  const dependencies = { api: bot.api, teamChatId: teamChat.chatId, reader: mtproto, llm, database: { ping: () => pingDatabase(database) } }
  const probeDependencies = () => checkDependencies(dependencies, PROBE_TIMEOUT_MS)
  const startedAt = new Date()
  let schedule: Schedule | undefined
  const ownerTelegramId = config.panel?.ownerTelegramId
  const edits = quizEdits({
    store: quizChanges(database),
    record: audit,
    // Without the panel, nothing makes requests
    notices: config.panel ? requestNotices({ settings, messenger, trainerChat, panelUrl: config.panel.url, ownerTelegramId }) : [],
    report: toAdmins
  })
  const practiceTimesChanged = async () => { await schedule?.practiceTimesChanged() }
  const saveSettings = updateSettings({
    store: settingsStore,
    audit,
    conflict: settingsConflict({ calendar, store: overrideStore, extras: extraStore, attendance }),
    rearm: async now => {
      await practiceTimesChanged()
      await attendance.armNextChecks(now)
    },
    rulesChat: config.rulesChat
  })
  const toTournamentChat = config.tournamentChat && messenger(config.tournamentChat)
  const teamTournaments = config.panel && tournaments({
    store: tournamentRows(database), record: audit, report: toAdmins, panelUrl: config.panel.url,
    // No preview: its card would repeat the post
    post: toTournamentChat && ((html, replyIfThere) => toTournamentChat.text(html, { linkPreview: false, replyIfThere }))
  })
  const syncCalendar = config.sharedCalendar && calendarSync({
    calendar: nextcloudCalendar(config.sharedCalendar),
    events: async now => [...trainingEvents(calendar)(now), ...await teamTournaments?.events() ?? []],
    report: toAdmins
  })
  const catalog = quizCatalog({ bank, store: storedQuizzes, flags, chat: config.rulesChat })
  const api = config.panel && teamTournaments && panelRoutes(panelAccess({
    provider: telegramLogin({ ...config.panel, redirectUri: new URL('/auth/callback', config.panel.url) }),
    sessions: sessions(database),
    isChatMember: chatMembership(bot.api),
    roleChats: { admin: adminChatId, trainer: trainerChat.chatId, user: teamChat.chatId },
    ownerTelegramId: config.panel.ownerTelegramId,
    guestKey: config.panel.guestKey
  }), config.panel.url, {
    config, settings, status: trainingStatus(calendar, attendance), stateOf: trainingState(calendar), trainingsAhead: trainingsAhead(calendar), trainingsOfMonth: trainingsOfMonth(calendar, attendanceRecords),
    attendance, announceOnce: trainingAnnouncer.announceOnce, overrides, extras: extraTrainings({ calendar, store: extraStore, practiceTimesChanged }), audit, settingsStore, updateSettings: saveSettings, attendanceYear: attendanceYear(attendanceRecords, teamChat),
    quizCatalog: catalog, quizEdits: edits, rulesQuiz, nextTraining, dependencies: probeDependencies, startedAt, version,
    tournaments: teamTournaments
  })
  const files = staticFiles(PANEL_DIST_DIR, config.panel && teamTournaments && linkCards({ tournament: teamTournaments.card, question: catalog.card, panelUrl: config.panel.url }))
  const assets = staticFiles(ASSETS_DIR)
  const panel = api && (async (...route: Parameters<typeof api>) => await api(...route) || await assets(...route) || await files(...route))
  const commands = allCommands({
    config, settings, calendar, messages, announcer: trainingAnnouncer, overrides, attendance, rulesQuiz, publisher, nextTraining, bank,
    backfillAttendance: attendanceBackfill({ teamChat, retentionDays: config.database.purge.retentionDays, attendance: attendanceRecords, posts: storedPosts, archive }),
    quizReview: ownerTelegramId === undefined ? undefined : { edits, ownerTelegramId },
    recoverVotes: votesRecovery({ chat: config.rulesChat, store: storedQuizzes, readVotes: votesReader(bot.api), buttonsOf: flagButtons }),
    llmEnabled: llm.enabled, dependencies: probeDependencies, startedAt, version
  })
  routeCommands(bot, commands, adminChatId, messenger, [quizFlagButtons({ bank, store: flags, panelUrl: config.panel?.url })])
  routeReactions(bot, teamChat.chatId, update => recordReaction(storedPosts, teamChat, update))
  routePolls(bot, votes => recordVotes(storedQuizzes, votes))

  /** Flags a chat the history is read in that the account cannot see. */
  const reportUnresolvedChats = async (readChats: Record<string, string>): Promise<void> => {
    for (const { name, error } of await history.unresolvedChats(readChats)) {
      log.error(`MTProto account cannot resolve the ${name} chat ${readChats[name]} - history reads there will fail (is the account a member, the chat among its 100 latest dialogs?)`, error)
    }
  }

  let health: Server | undefined

  const start = async (onPollingStopped: (error: unknown) => void): Promise<void> => {
    // Before anything runs: the quiz, the history and the team settings live there
    await pingDatabase(database)
    await settingsStore.load(config.team)
    await overrideStore.load()
    await extraStore.load()
    const rulesChat = settings().rulesQuiz.enabled ? config.rulesChat : undefined
    health = startHealthServer(dependencies, healthPort, PROBE_TIMEOUT_MS, panel)
    publishCommandMenus(bot.api, commands, adminChatId).catch((error: unknown) => {
      log.error('Registering bot commands', error)
    })

    // For the first-start imports and /attendance_backfill alone: a failure must not take the scheduler down with it
    try {
      await mtproto.connect()
      void reportUnresolvedChats({
        team: teamChat.chatId,
        ...(rulesChat && { rules: rulesChat.chatId })
      })
    } catch (error) {
      log.error('Connecting MTProto reader - the history imports and /attendance_backfill try again when they run', error)
    }
    // Before the answer is re-armed, which reads it
    if (config.rulesChat) {
      // With the quiz off too: the panel can turn it on, and the rotation must not start over then
      await importQuizHistory(config.rulesChat, quizArchive(history), storedQuizzes).catch((error: unknown) => {
        log.error('Importing the quiz history - retried at the next start, while the database holds none', error)
      })
    }

    schedule = startSchedule({
      config, calendar, announcer: trainingAnnouncer, attendance, rulesQuiz, messenger,
      purgeTrainings: now => purgeExpiredTrainings(storedPosts, now, config.database.purge),
      recordAttendance: recordStartedTrainings,
      remindOfDeadlines: async now => { await teamTournaments?.remindOfDeadlines(now) },
      syncCalendar: async now => { await syncCalendar?.(now) }
    })

    await new Promise<void>(resolve => {
      bot.start({ allowed_updates: ALLOWED_UPDATES, onStart: () => { resolve() } }).catch((error: unknown) => {
        onPollingStopped(error)
        resolve()
      })
    })

    const now = new Date()
    const seasonConfig = calendar.seasonConfigOn(now)
    const llmName = llm.enabled() ? `Ollama (${config.ollama.model})` : 'Template-only'
    log.bot(`${EMOJIS.FRISBEE} Dot started | ${EMOJIS.CALENDAR} ${seasonConfig.season} at ${seasonConfig.location.name} | ${EMOJIS.RUNNER} ${calendar.trainingDaysText(seasonConfig.season)} | ${EMOJIS.ROBOT} LLM: ${llmName} | ${EMOJIS.THUMBS_UP} min ${seasonConfig.minAttendance}`)
  }

  /** Stops every service, giving up after SHUTDOWN_DEADLINE_MS: a hanging one must not hold the exit. */
  const stop = async (): Promise<void> => {
    attendance.stop()
    rulesQuiz.stop()
    const stopped = Promise.all([
      bot.stop(),
      schedule?.stop(),
      new Promise(resolve => { if (health) health.close(resolve); else resolve(undefined) }),
      mtproto.disconnect(),
      database.$disconnect()
    ])
    try {
      await withTimeout(stopped, SHUTDOWN_DEADLINE_MS, `Shutdown did not finish within ${SHUTDOWN_DEADLINE_MS / 1000}s`)
    } catch (error) {
      log.error('Stopping', error)
    }
  }

  return { start, stop }
}
