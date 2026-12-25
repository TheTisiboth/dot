import { type StandardSchemaV1, revalidateLogic } from '@tanstack/react-form'
import { type UseMutationResult } from '@tanstack/react-query'
import { useAppForm } from '@/components/ui/form'
import { fieldErrorsText } from '@/errors'

/** A settings form saved whole by `save`: checked from the first Save on, the outcome of a Save forgotten at the next change. */
export function useSettingsForm<Settings>(settings: Settings, schema: StandardSchemaV1<Settings>, save: UseMutationResult<Settings, Error, Settings>) {
  const form = useAppForm({
    defaultValues: settings,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    listeners: { onChange: () => { save.reset() } },
    onSubmit: async ({ value, formApi }) => {
      await save.mutateAsync(value)
      // The page stays open: the next changes wait for their own Save to be checked, those made while saving are kept
      formApi.reset(formApi.state.values, { keepDefaultValues: true })
    }
  })
  return { form, outcome: { saved: save.isSuccess, refused: save.error ? fieldErrorsText(save.error) : undefined } }
}
