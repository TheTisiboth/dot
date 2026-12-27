import { type StandardSchemaV1 } from '@tanstack/react-form'
import { trainerSettingsSchema } from '#contract'
import { checkedBy } from '@/components/ui/forms/form'
import { type ApiOutputs } from '@/lib/orpc'

export type TrainerSettings = ApiOutputs['trainerSettings']

/** What the parts of the trainers' form are written against; the values come from the server. */
export const trainerForm = { defaultValues: {} as TrainerSettings, ...checkedBy<StandardSchemaV1<TrainerSettings>>(trainerSettingsSchema) }
