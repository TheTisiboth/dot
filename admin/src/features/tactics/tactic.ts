import { type z } from 'zod'
import { type tacticSchema } from '#contract'
import { type ApiOutputs } from '@/lib/orpc'

export type Tactic = ApiOutputs['tactics'][number]
export type TacticDetails = Tactic['details']

type Written = z.input<typeof tacticSchema>
/** A tactic being written: its side is picked in the form. */
export type TacticDraft = Omit<Written, 'side'> & Partial<Pick<Written, 'side'>>

export const NEW_TACTIC: TacticDraft = { title: '', modes: [], summary: '', description: '', cover: null, goals: [], roles: [], aliases: [], media: [], links: [] }
