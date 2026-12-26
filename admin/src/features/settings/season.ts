import { daysUntil, formatDays } from '@/lib/format'
import { type TrainerSettings } from './trainerForm'

export const SEASONS = ['winter', 'summer'] as const
export type Season = typeof SEASONS[number]

export const SEASON_LABELS: Record<Season, string> = { winter: 'Winter', summer: 'Summer' }

const startText = ({ month, day }: TrainerSettings['seasons'][Season]['startDate']): string => new Date(2025, month - 1, day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

export const seasonSummary = ({ seasons, trainingBreak }: Pick<TrainerSettings, 'seasons' | 'trainingBreak'>): string => {
  const starts = `Winter from ${startText(seasons.winter.startDate)}, summer from ${startText(seasons.summer.startDate)}`
  const breakAhead = trainingBreak?.from && trainingBreak.to && daysUntil(trainingBreak.to) >= 0
  return breakAhead ? `${starts}, no trainings ${formatDays(trainingBreak.from, trainingBreak.to)}` : starts
}
