import { type StandardSchemaV1, revalidateLogic } from '@tanstack/react-form'
import { type UseMutationResult } from '@tanstack/react-query'
import { useAppForm } from '@/components/ui/form'
import { fieldErrorsText } from '@/lib/errors'

/** A settings form saved whole by `save`, with the version its values are from: checked from the first Save on, the outcome of a Save forgotten at the next change. */
export function useSettingsForm<Settings extends { version: string }>(settings: Settings, schema: StandardSchemaV1<Settings>, save: UseMutationResult<Settings, Error, Settings>) {
  const form = useAppForm({
    defaultValues: settings,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    listeners: { onChange: () => { save.reset() } },
    onSubmit: async ({ value, formApi }) => {
      const { version } = await save.mutateAsync(value)
      // The page stays open: the next changes wait for their own Save to be checked, those made while saving are kept
      formApi.reset({ ...formApi.state.values, version }, { keepDefaultValues: true })
    }
  })
  return { form, outcome: { saved: save.isSuccess, refused: save.error ? fieldErrorsText(save.error) : undefined } }
}
