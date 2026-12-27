import type { ServerType } from '@hono/node-server'
import type { Bot } from 'grammy'
import { Hono } from 'hono'
import type { Ollama } from 'ollama'
import type { BotConfig, Settings } from './config/env'
import { DEFAULT_TEAM_SETTINGS } from './config/teamSettings'
import { trainingCalendar } from './training/domain/calendar'
import { llmWriter } from './adapters/ollama/llmWriter'
import { trainingMessages } from './training/application/messages'
import { senderFor } from './adapters/telegram/sender'
import { timer } from './adapters/scheduler/timer'
import { AttendanceMonitor } from './training/application/attendance'
import { announcer } from './training/application/announcer'
import { type Schedule, startSchedule } from './adapters/scheduler/schedule'
import { RulesQuizService } from './quiz/application/service'
import { type NextTraining } from './quiz/ports'
import { quizPublisher } from './quiz/application/publisher'
import { purgeExpiredTrainings } from './training/application/purge'
import { PROBE_TIMEOUT_MS, checkDependencies, startHealthServer } from './adapters/http/server'
import { linkCards } from './adapters/http/linkCards'
import { staticFiles } from './adapters/http/staticFiles'
import { publishCommandMenus, routeCommands } from './adapters/commands/registry'
import { allCommands } from './adapters/commands'
import { EMOJIS } from './shared/emojis'
import { failureAlert } from './shared/report'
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
import { attendanceYear, hasJoined, recordAttendance } from './training/application/attendanceHistory'
import { quizCatalog } from './quiz/application/catalog'
import { quizEdits } from './quiz/application/edits'
import { flagRemoval } from './quiz/application/flag'
import { flagButtons, quizFlagButtons } from './adapters/commands/quizFlags'
import { answerButtons, tournamentAnswerButtons } from './adapters/commands/tournamentAnswers'
import { requestNotices } from './adapters/commands/quizRequests'
import { trainingEvents, trainingState, trainingStatus, trainingsAhead, trainingsOfMonth } from './training/application/status'
import { attendanceHistory } from './adapters/db/attendanceHistory'
import { panelAccess } from './panel/application/access'
import { updateSettings } from './panel/application/settings'
import { sessions } from './adapters/db/sessions'
import { auditLog } from './adapters/db/auditLog'
import { tournamentRows } from './adapters/db/tournaments'
import { tournaments } from './tournament/application/tournaments'
import { tacticRows } from './adapters/db/tactics'
import { tacticFiles } from './adapters/files/tacticFiles'
import { tactics } from './tactic/application/tactics'
import { type LivePost } from './tournament/ports'
import { nextcloudCalendar } from './adapters/caldav/nextcloudCalendar'
import { calendarSync } from './sharedCalendar/application/sync'
import { chatMembership } from './adapters/telegram/membership'
import { telegramLogin } from './adapters/oidc/telegramLogin'
import { miniAppLaunch } from './adapters/telegram/miniApp'
import { UPLOAD_MAX_MB } from './adapters/api/contract'
import { panelRoutes } from './adapters/api/http'

// Below Docker's 10s stop grace period, so the bot exits on its own before being killed
export const SHUTDOWN_DEADLINE_MS = 5_000
// Listing replaces Telegram's default, which leaves reactions out: every type handled must be here
const ALLOWED_UPDATES = ['message', 'callback_query', 'message_reaction', 'poll'] as const

/** The outside world the app talks to, built by the entry point. */
export interface Clients {
  bot: Bot;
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
export const buildApp = (config: BotConfig, { bot, ollama, database }: Clients, healthPort: number, version: string): App => {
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
  const { teamChat, trainerChat, adminChatId } = config.telegram
  const messenger = senderFor(bot.api)
  const toAdmins = (text: string) => messenger({ chatId: adminChatId }).plain(text)
  const alertFailures = failureAlert(toAdmins)
  const flags = quizFlags(database)
  const publisher = quizPublisher(messenger, flagButtons)
  const bank = quizBank(database)
  const storedQuizzes = quizPosts(database)
  const storedPosts = sentPosts(database)
  const attendanceRecords = attendanceHistory(database)
  const audit = auditLog(database)
  const nextTraining: NextTraining = { mode: () => calendar.nextTraining(new Date()).season === 'winter' ? 'indoor' : 'outdoor' }
  const rulesQuiz = new RulesQuizService({ chat: config.rulesChat, settings, publisher, nextTraining, history: storedQuizzes, timer, bank, store: storedQuizzes, alertFailures })
  const attendance = new AttendanceMonitor({ config, settings, calendar, messages, messenger, timer, store: storedPosts, history: storedPosts, alertFailures })
  const trainingAnnouncer = announcer({ config, settings, messages, attendance, messenger, store: storedPosts })
  const overrides = trainingOverrides({ config, calendar, store: overrideStore, attendance, messenger })
  const recordStartedTrainings = recordAttendance({ config, calendar, overrides: overrideStore, store: attendanceRecords })
  const dependencies = { api: bot.api, teamChatId: teamChat.chatId, llm, database: { ping: () => pingDatabase(database) } }
  const probeDependencies = () => checkDependencies(dependencies, PROBE_TIMEOUT_MS)
  const startedAt = new Date()
  let schedule: Schedule | undefined
  const ownerTelegramId = config.panel.ownerTelegramId
  const edits = quizEdits({
    store: quizChanges(database),
    record: audit,
    notices: requestNotices({ settings, messenger, trainerChat, panelUrl: config.panel.url, ownerTelegramId }),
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
  // No preview: its card would repeat the post
  const liveOptions = (post: LivePost) => ({ linkPreview: false, buttons: answerButtons(post, config.panel.url) })
  const teamTournaments = tournaments({
    store: tournamentRows(database), record: audit, settings: () => settings().tournaments, report: toAdmins, panelUrl: config.panel.url,
    chat: toTournamentChat && {
      post: (html, replyIfThere) => toTournamentChat.text(html, { linkPreview: false, replyIfThere }),
      postLive: post => toTournamentChat.text(post.html, liveOptions(post)),
      editLive: (postId, post) => toTournamentChat.edit(postId, post.html, liveOptions(post)),
      pin: toTournamentChat.pin,
      unpin: toTournamentChat.unpin
    }
  })
  const syncCalendar = config.sharedCalendar && calendarSync({
    calendar: nextcloudCalendar(config.sharedCalendar),
    events: async now => [...trainingEvents(calendar)(now), ...await teamTournaments.events()],
    report: toAdmins
  })
  const uploads = tacticFiles(config.tacticFilesDir, UPLOAD_MAX_MB * 1024 * 1024)
  const toTacticTopic = config.tacticChat && messenger(config.tacticChat)
  const teamTactics = tactics({
    store: tacticRows(database), files: uploads, record: audit, chat: toTacticTopic && { ...toTacticTopic, post: toTacticTopic.text }, settings: () => settings().tactics, report: toAdmins, panelUrl: config.panel.url
  })
  const catalog = quizCatalog({ bank, store: storedQuizzes, flags, chat: config.rulesChat })
  const api = panelRoutes(panelAccess({
    provider: telegramLogin({ ...config.panel, redirectUri: new URL('/auth/callback', config.panel.url) }),
    miniApp: miniAppLaunch(config.telegram.token),
    sessions: sessions(database),
    isChatMember: chatMembership(bot.api),
    roleChats: { admin: adminChatId, trainer: trainerChat.chatId, user: teamChat.chatId },
    ownerTelegramId: config.panel.ownerTelegramId,
    guestKey: config.panel.guestKey
  // Known once polling starts, before anyone can open the panel
  }), config.panel.url, () => bot.botInfo.username, {
    config, settings, status: trainingStatus(calendar, attendance, settings), stateOf: trainingState(calendar), trainingsAhead: trainingsAhead(calendar), trainingsOfMonth: trainingsOfMonth(calendar, attendanceRecords),
    attendance, announceOnce: trainingAnnouncer.announceOnce, overrides, extras: extraTrainings({ calendar, store: extraStore, practiceTimesChanged }), audit, settingsStore, updateSettings: saveSettings, attendanceYear: attendanceYear(attendanceRecords, teamChat), hasJoined: hasJoined(attendanceRecords, teamChat),
    quizCatalog: catalog, quizEdits: edits, removeFlag: flagRemoval(flags), rulesQuiz, nextTraining, dependencies: probeDependencies, startedAt, version,
    tournaments: teamTournaments, tactics: teamTactics, tacticFiles: uploads
  })
  const files = staticFiles(PANEL_DIST_DIR, linkCards({ tournament: teamTournaments.card, tactic: teamTactics.card, question: catalog.card, panelUrl: config.panel.url }))
  const assets = staticFiles(ASSETS_DIR)
  const panel = new Hono().route('/', api).route('/', assets).route('/', files)
  const commands = allCommands({
    config, settings, calendar, messages, announcer: trainingAnnouncer, overrides, attendance, rulesQuiz, publisher, nextTraining, bank,
    quizReview: ownerTelegramId === undefined ? undefined : { edits, ownerTelegramId },
    recoverVotes: votesRecovery({ chat: config.rulesChat, store: storedQuizzes, readVotes: votesReader(bot.api), buttonsOf: flagButtons }),
    llmEnabled: llm.enabled, dependencies: probeDependencies, startedAt, version
  })
  routeCommands(bot, commands, adminChatId, messenger, [quizFlagButtons({ bank, store: flags, panelUrl: config.panel.url }), tournamentAnswerButtons(teamTournaments)])
  routeReactions(bot, teamChat.chatId, update => recordReaction(storedPosts, teamChat, update))
  routePolls(bot, votes => recordVotes(storedQuizzes, votes))

  let health: ServerType | undefined

  const start = async (onPollingStopped: (error: unknown) => void): Promise<void> => {
    // Before anything runs: the quiz, the history and the team settings live there
    await pingDatabase(database)
    await settingsStore.load(DEFAULT_TEAM_SETTINGS)
    await overrideStore.load()
    await extraStore.load()
    health = startHealthServer(dependencies, healthPort, PROBE_TIMEOUT_MS, panel)
    publishCommandMenus(bot.api, commands, adminChatId).catch((error: unknown) => {
      log.error('Registering bot commands', error)
    })

    schedule = startSchedule({
      config, calendar, announcer: trainingAnnouncer, attendance, rulesQuiz, messenger,
      purgeTrainings: async now => {
        await purgeExpiredTrainings(storedPosts, now, settings().purge)
        await teamTactics.removeUnusedFiles(now)
      },
      recordAttendance: recordStartedTrainings,
      remindOfDeadlines: async now => {
        await teamTournaments.remindOfDeadlines(now)
        await teamTournaments.checkPins(now)
        // Not awaited: it waits between posts, which must not hold up a shutdown
        void teamTactics.showMissing()
      },
      syncCalendar: async now => { await syncCalendar?.(now) }
    })

    await new Promise<void>(resolve => {
      bot.start({ allowed_updates: ALLOWED_UPDATES, onStart: () => { resolve() } }).catch((error: unknown) => {
        onPollingStopped(error)
        resolve()
      })
    })

    const now = new Date()
    await teamTournaments.catchUpLivePosts(now)
    const seasonConfig = calendar.seasonConfigOn(now)
    const llmName = llm.enabled() ? `Ollama (${config.ollama.model})` : 'Template-only'
    log.bot(`${EMOJIS.FRISBEE} Dot started | ${EMOJIS.CALENDAR} ${seasonConfig.season} at ${seasonConfig.location.name} | ${EMOJIS.RUNNER} ${calendar.trainingDaysText(seasonConfig.season)} | ${EMOJIS.ROBOT} LLM: ${llmName} | ${EMOJIS.THUMBS_UP} min ${seasonConfig.minAttendance}`)
  }

  /** Stops every service, giving up after SHUTDOWN_DEADLINE_MS: a hanging one must not hold the exit. */
  const stop = async (): Promise<void> => {
    // After the schedule: its startup catch-up may still be sending, arming checks and a quiz answer as it goes
    const scheduleStopped = (schedule?.stop() ?? Promise.resolve()).then(() => {
      attendance.stop()
      rulesQuiz.stop()
    })
    const stopped = Promise.all([
      bot.stop(),
      scheduleStopped.then(() => database.$disconnect()),
      new Promise(resolve => { if (health) health.close(resolve); else resolve(undefined) })
    ])
    try {
      await withTimeout(stopped, SHUTDOWN_DEADLINE_MS, `Shutdown did not finish within ${SHUTDOWN_DEADLINE_MS / 1000}s`)
    } catch (error) {
      log.error('Stopping', error)
    }
  }

  return { start, stop }
}
