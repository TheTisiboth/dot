import { DAY_MS } from '#shared/time'

/** Training rows of trainings that started before this are past their retention (ADR DOT-012). */
export const retentionCutoff = (now: Date, retentionDays: number): Date => new Date(now.getTime() - retentionDays * DAY_MS)
