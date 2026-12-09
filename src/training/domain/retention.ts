import { DAY_MS } from '#shared/time'

/** Training rows are kept this long after their training started (ADR DOT-012). */
export const RETENTION_DAYS = 14

/** Training rows of trainings that started before this are past their retention. */
export const retentionCutoff = (now: Date): Date => new Date(now.getTime() - RETENTION_DAYS * DAY_MS)
