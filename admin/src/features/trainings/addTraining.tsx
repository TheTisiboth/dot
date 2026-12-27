import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { type z } from 'zod'
import { extraTrainingSchema } from '#contract'
import { DatePicker } from '@/components/ui/forms/datePicker'
import { checkedBy, useAppForm } from '@/components/ui/forms/form'
import { Labelled } from '@/components/ui/forms/labelled'
import { Panel } from '@/components/ui/layout/panel'
import { Refusal } from '@/components/ui/feedback/refusal'
import { type ApiOutputs, useOrpc } from '@/lib/orpc'

const extraTrainingFields = extraTrainingSchema.omit({ date: true })

/** The fields of a training on `date`, from the `usual` time and place of its season once known. */
function ExtraTraining({ date, usual, onDone }: { date: string; usual: ApiOutputs['usualTraining'] | undefined; onDone: () => void }) {
  const orpc = useOrpc()
  const add = useMutation(orpc.addTraining.mutationOptions({ onSuccess: onDone }))
  const draft: z.input<typeof extraTrainingFields> = { time: usual?.time ?? '', location: { name: usual?.location.name ?? '', url: usual?.location.url } }
  const form = useAppForm({
    defaultValues: draft,
    ...checkedBy(extraTrainingFields),
    onSubmit: async ({ value }) => { await add.mutateAsync({ date, ...value }) }
  })
  return (
    <form.AppForm>
      <form.PanelForm action="Add the training" pending={!usual || add.isPending} error={add.error} onBack={onDone}>
        {usual && (
          <>
            <form.AppField name="time">{field => <field.TimeField label="Start time" />}</form.AppField>
            <form.AppField name="location.name">{field => <field.TextField label="Place" />}</form.AppField>
            <form.AppField name="location.url">{field => <field.TextField label="Map link" type="url" optional />}</form.AppField>
          </>
        )}
        <p className="w-full text-muted-foreground">The bot announces it 24h before. If it starts sooner than that, use "Announce now" in the list.</p>
      </form.PanelForm>
    </form.AppForm>
  )
}

export function AddTraining({ onDone }: { onDone: () => void }) {
  const orpc = useOrpc()
  const [date, setDate] = useState('')
  const { data: usual, error } = useQuery(orpc.usualTraining.queryOptions({ input: { date }, enabled: date !== '', placeholderData: keepPreviousData }))
  return (
    <Panel label="Add a training">
      <p className="w-full font-medium">Add a training on a day without one. The weekly trainings stay as they are.</p>
      <Labelled label="Date">
        <DatePicker value={date} onPick={setDate} />
      </Labelled>
      {/* Another season's usual time and place replace the fields; within one, what was typed stays */}
      <ExtraTraining key={JSON.stringify(usual)} date={date} usual={usual} onDone={onDone} />
      <Refusal error={error} className="w-full" />
    </Panel>
  )
}
