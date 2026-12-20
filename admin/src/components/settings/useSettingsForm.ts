import { type StandardSchemaV1 } from '@tanstack/react-form'
import { type UseMutationResult } from '@tanstack/react-query'
import { useAppForm } from '@/components/form'
import { fieldErrorsText } from '@/errors'

/** A settings form saved whole by `save`: checked as it is typed, the outcome of a Save forgotten at the next change. */
export function useSettingsForm<Settings>(settings: Settings, schema: StandardSchemaV1<Settings>, save: UseMutationResult<Settings, Error, Settings>) {
  const form = useAppForm({
    defaultValues: settings,
    validators: { onChange: schema },
    listeners: { onChange: () => { save.reset() } },
    onSubmit: async ({ value }) => { await save.mutateAsync(value) }
  })
  return { form, outcome: { saved: save.isSuccess, refused: save.error ? fieldErrorsText(save.error) : undefined } }
}
