import type { Api } from 'grammy'
import type { BotConfig } from '#config/env'
import { type SeasonManager } from '#training/domain/season'
import { type TrainingMessages } from '#training/application/messages'
import { type Announcer } from '#training/application/announcer'
import { type AttendanceMonitor } from '#training/application/attendance'
import { type RulesQuizService } from '#quiz/application/service'
import { type QuizPublisher } from '#quiz/application/publisher'
import { type NextTraining } from '#quiz/ports'
import { type Check } from '#health/server'
import { publicCommands } from './public'
import { practiceCommand, quizCommands } from './quiz'
import { statusCommand } from './status'
import { trainingCommands } from './training'
import { type Command } from './registry'

interface CommandDeps {
  config: BotConfig;
  api: Api;
  seasonManager: SeasonManager;
  messages: TrainingMessages;
  announcer: Announcer;
  attendance: AttendanceMonitor;
  rulesQuiz: RulesQuizService;
  publisher: QuizPublisher;
  nextTraining: NextTraining;
  llmEnabled: boolean;
  mtprotoUp: () => boolean;
  dependencies: () => Promise<Record<string, Check>>;
  startedAt: Date;
  version: string;
}

/** Every command the bot has, in the order /help lists them: the one place that says which exist. */
export const allCommands = ({ config, api, seasonManager, messages, announcer, attendance, rulesQuiz, publisher, nextTraining, llmEnabled, mtprotoUp, dependencies, startedAt, version }: CommandDeps): Command[] => [
  ...publicCommands({ teamChat: config.telegram.teamChat, seasonManager, attendance, mtprotoUp }),
  practiceCommand({ publisher, nextTraining }),
  ...trainingCommands({ config, api, seasonManager, messages, announcer, rulesQuiz, attendance, llmEnabled }),
  ...quizCommands(rulesQuiz, publisher),
  statusCommand({ config, seasonManager, attendance, rulesQuiz, nextTraining, dependencies, startedAt, version })
]
