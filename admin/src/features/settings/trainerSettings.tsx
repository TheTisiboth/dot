import { useMutation, useSuspenseQuery } from '@tanstack/react-query'
import { trainerSettingsSchema } from '#contract'
import { useOrpc } from '@/lib/orpc'
import { QuizSection } from './quizSection'
import { SavedForm } from './savedForm'
import { type Season } from './season'
import { SeasonSection } from './seasonSection'
import { type SectionName } from './sections'
import { SettingsSections } from './settingsSection'
import { TacticsSection } from './tacticsSection'
import { TournamentsSection } from './tournamentsSection'
import { TrainingsSection } from './trainingsSection'
import { useSettingsForm } from './useSettingsForm'

/** What the bot does in the chats, and when the trainings are: for trainers. */
export function TrainerSettings({ opened, season }: { opened: SectionName | undefined; season: Season }) {
  const orpc = useOrpc()
  const { data: settings } = useSuspenseQuery(orpc.trainerSettings.queryOptions())
  const save = useMutation(orpc.updateTrainerSettings.mutationOptions())
  const { form, outcome } = useSettingsForm(settings, trainerSettingsSchema, save)
  return (
    <form.AppForm>
      <SavedForm {...outcome}>
        <SettingsSections title="What the bot posts">
          <TrainingsSection form={form} opened={opened} />
          <QuizSection form={form} opened={opened} />
          <TournamentsSection form={form} opened={opened} />
          <TacticsSection form={form} />
        </SettingsSections>
        <SettingsSections title="When the trainings are">
          <SeasonSection form={form} opened={opened} season={season} />
        </SettingsSections>
      </SavedForm>
    </form.AppForm>
  )
}
