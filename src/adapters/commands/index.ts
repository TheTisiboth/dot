import type { BotConfig, Settings } from '#config/env'
import { type TrainingCalendar } from '#training/domain/calendar'
import { type TrainingMessages } from '#training/application/messages'
import { type Announcer } from '#training/application/announcer'
import { type TrainingOverrides } from '#training/application/overrides'
import { trainingStatus } from '#training/application/status'
import { type AttendanceMonitor } from '#training/application/attendance'
import { type AttendanceBackfill } from '#training/application/backfillAttendance'
import { type RulesQuizService } from '#quiz/application/service'
import { type QuizPublisher } from '#quiz/application/publisher'
import { type QuizEdits } from '#quiz/application/edits'
import { type VotesRecovery } from '#quiz/application/recoverVotes'
import { type NextTraining, type QuizBank } from '#quiz/ports'
import { publicCommands } from './public'
import { practiceCommand, quizCommands, quizVotesCommand } from './quiz'
import { type Dependencies, healthCommand, statusCommand } from './status'
import { attendanceBackfillCommand, trainingCommands } from './training'
import { overrideCommands } from './overrides'
import { quizRequestCommand } from './quizRequests'
import { type Command } from './registry'

interface CommandDeps {
  config: BotConfig;
  settings: Settings;
  calendar: TrainingCalendar;
  messages: TrainingMessages;
  announcer: Announcer;
  overrides: TrainingOverrides;
  attendance: AttendanceMonitor;
  backfillAttendance: AttendanceBackfill;
  rulesQuiz: RulesQuizService;
  publisher: QuizPublisher;
  nextTraining: NextTraining;
  bank: QuizBank;
  /** With the admin panel only: the owner reviews quiz changes from Telegram too. */
  quizReview?: { edits: QuizEdits; ownerTelegramId: string };
  /** With the flags only: reading a poll's votes puts the flag button under it. */
  recoverVotes?: VotesRecovery;
  llmEnabled: () => boolean;
  historyReadable: () => boolean;
  dependencies: Dependencies;
  startedAt: Date;
  version: string;
}

/** Every command the bot has, in the order /help lists them: the one place that says which exist. */
export const allCommands = ({ config, settings, calendar, messages, announcer, overrides, attendance, backfillAttendance, rulesQuiz, publisher, nextTraining, bank, quizReview, recoverVotes, llmEnabled, historyReadable, dependencies, startedAt, version }: CommandDeps): Command[] => [
  ...publicCommands({ teamChat: config.telegram.teamChat, calendar, attendance, historyReadable }),
  practiceCommand({ publisher, nextTraining, bank }),
  ...trainingCommands({ settings, calendar, messages, announcer, rulesQuiz, attendance, llmEnabled }),
  attendanceBackfillCommand(backfillAttendance),
  ...overrideCommands({ calendar, overrides }),
  ...quizCommands(rulesQuiz, publisher),
  ...recoverVotes ? [quizVotesCommand(rulesQuiz, recoverVotes)] : [],
  ...quizReview ? [quizRequestCommand(quizReview)] : [],
  statusCommand({ config, settings, status: trainingStatus(calendar, attendance), rulesQuiz, nextTraining, dependencies, startedAt, version }),
  healthCommand(dependencies)
]
