import { useMutation, useSuspenseQuery } from '@tanstack/react-query'
import { useStore } from '@tanstack/react-form'
import { Link } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { trainerSettingsSchema } from '#contract'
import { type SectionName, SettingsSection, SettingsSections, isInvalid, numberText } from '@/components/settings/settingsSection'
import { useSettingsForm } from '@/components/settings/useSettingsForm'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Folder, folderTab } from '@/components/ui/folder'
import { daysUntil, formatDays } from '@/format'
import { type ApiOutputs, useOrpc } from '@/orpc'

export const SEASONS = ['winter', 'summer'] as const
type Season = typeof SEASONS[number]
type Settings = ApiOutputs['trainerSettings']

const SEASON_LABELS: Record<Season, string> = { winter: 'Winter', summer: 'Summer' }
const HOURS_BEFORE = 'hours before the training'

const trainingsSummary = ({ postsEnabled, reminderEnabled, reminderHoursBefore, cancelNoticeEnabled, cancelHoursBefore }: Settings['attendance']): string => {
  if (!postsEnabled) return 'Off. No announcement, reminder or alert'
  return [
    'Announced the day before',
    reminderEnabled ? `team reminded ${numberText(reminderHoursBefore)} h before` : 'no reminder',
    cancelNoticeEnabled ? `trainers alerted ${numberText(cancelHoursBefore)} h before` : 'no alert to the trainers'
  ].join(', ')
}

const tournamentsSummary = ({ postsEnabled, deadlineReminderEnabled, reminderDaysBefore }: Settings['tournaments']): string => {
  if (!postsEnabled) return 'Off. No post, no reminder to apply'
  return deadlineReminderEnabled ? `Posted when added, team reminded to apply ${numberText(reminderDaysBefore)} days before the deadline` : 'Posted when added, no reminder to apply'
}

const startText = ({ month, day }: Settings['seasons'][Season]['startDate']): string => new Date(2025, month - 1, day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

const seasonSummary = ({ seasons, trainingBreak }: Pick<Settings, 'seasons' | 'trainingBreak'>): string => {
  const starts = `Winter from ${startText(seasons.winter.startDate)}, summer from ${startText(seasons.summer.startDate)}`
  const breakAhead = trainingBreak?.from && trainingBreak.to && daysUntil(trainingBreak.to) >= 0
  return breakAhead ? `${starts}, no trainings ${formatDays(trainingBreak.from, trainingBreak.to)}` : starts
}

/** What the bot does in the chats, and when the trainings are: for trainers. */
export function TrainerSettings({ opened, season }: { opened: SectionName | undefined; season: Season }) {
  const orpc = useOrpc()
  const { data: settings } = useSuspenseQuery(orpc.trainerSettings.queryOptions())
  const save = useMutation(orpc.updateTrainerSettings.mutationOptions())
  const { form, outcome } = useSettingsForm(settings, trainerSettingsSchema, save)
  const { values: { attendance, seasons, trainingBreak, rulesQuiz, tournaments, tactics }, errors } = useStore(form.store)
  /** What a checkbox turned off hides, unless it is what keeps Save off. */
  const shown = (enabled: boolean, path: string) => enabled || isInvalid(errors, [path])
  const otherSeason = season === 'winter' ? 'summer' : 'winter'

  return (
    <form.AppForm>
      <form.SavedForm {...outcome}>
        <SettingsSections title="What the bot posts">
          <SettingsSection
            title="Trainings"
            name={attendance.postsEnabled ? 'trainings' : undefined}
            opened={opened}
            invalid={isInvalid(errors, ['attendance'])}
            summary={trainingsSummary(attendance)}
            toggle={<form.AppField name="attendance.postsEnabled">{field => <field.SwitchField label="Post trainings in the team chat" />}</form.AppField>}
          >
            <form.AppField name="attendance.reminderEnabled">{field => <field.CheckboxField label="Remind the team if players are missing" />}</form.AppField>
            {shown(attendance.reminderEnabled, 'attendance.reminderHoursBefore') && <div className="pl-6"><form.AppField name="attendance.reminderHoursBefore">{field => <field.NumberField label="Reminder" unit={HOURS_BEFORE} />}</form.AppField></div>}
            <form.AppField name="attendance.cancelNoticeEnabled">{field => <field.CheckboxField label="Alert the trainers if players are still missing" hint="It suggests cancelling. The bot never cancels by itself." />}</form.AppField>
            {shown(attendance.cancelNoticeEnabled, 'attendance.cancelHoursBefore') && <div className="pl-6"><form.AppField name="attendance.cancelHoursBefore">{field => <field.NumberField label="Alert" unit={HOURS_BEFORE} />}</form.AppField></div>}
            <form.AppField name="attendance.trainerRequestEnabled">{field => <field.CheckboxField label="Ask the trainers who can coach" />}</form.AppField>
          </SettingsSection>

          <SettingsSection
            title="Rules quiz"
            name={rulesQuiz.enabled ? 'quiz' : undefined}
            opened={opened}
            invalid={isInvalid(errors, ['rulesQuiz'])}
            summary={rulesQuiz.enabled ? 'A question the day before each training, at its time' : 'Off. No question'}
            toggle={<form.AppField name="rulesQuiz.enabled">{field => <field.SwitchField label="Post quiz questions" />}</form.AppField>}
          >
            <form.AppField name="rulesQuiz.answerDelayMinutes">{field => <field.NumberField label="Give the answer" unit="minutes after the question" />}</form.AppField>
            <form.AppField name="rulesQuiz.signalsEveryOther">{field => <field.CheckboxField label="Every other question is a hand signal" />}</form.AppField>
            <form.AppField name="rulesQuiz.requestNoticesEnabled">{field => <field.CheckboxField label="Tell the trainer chat when someone asks to change a question" />}</form.AppField>
          </SettingsSection>

          <SettingsSection
            title="Tournaments"
            name={tournaments.postsEnabled ? 'tournaments' : undefined}
            opened={opened}
            invalid={isInvalid(errors, ['tournaments'])}
            summary={tournamentsSummary(tournaments)}
            toggle={<form.AppField name="tournaments.postsEnabled">{field => <field.SwitchField label="Post new tournaments" />}</form.AppField>}
          >
            <form.AppField name="tournaments.deadlineReminderEnabled">{field => <field.CheckboxField label="Remind the team to apply" hint="Only while the team has not applied yet." />}</form.AppField>
            {shown(tournaments.deadlineReminderEnabled, 'tournaments.reminderDaysBefore') && <div className="pl-6"><form.AppField name="tournaments.reminderDaysBefore">{field => <field.NumberField label="Reminder" unit="days before the deadline" />}</form.AppField></div>}
          </SettingsSection>

          <SettingsSection
            title="Tactics"
            summary={tactics.postsEnabled ? 'Posted and pinned when added' : 'Off. New ones are on the panel only'}
            toggle={<form.AppField name="tactics.postsEnabled">{field => <field.SwitchField label="Post and pin new tactics" />}</form.AppField>}
          />
        </SettingsSections>

        <SettingsSections title="When the trainings are">
          <SettingsSection
            title="Season schedule"
            name="season"
            opened={opened}
            invalid={isInvalid(errors, ['seasons', 'trainingBreak'])}
            summary={seasonSummary({ seasons, trainingBreak })}
          >
            <form.AppField name="trainingBreak">
              {field => (
                <label className="flex items-start gap-2 text-sm">
                  <Checkbox checked={field.state.value !== undefined} onChange={event => { field.handleChange(event.target.checked ? { from: '', to: '' } : undefined) }} className="mt-0.5" />
                  <span className="flex flex-col">
                    No trainings between two dates
                    <span className="text-muted-foreground">For holidays: nothing is planned or announced on those days.</span>
                  </span>
                </label>
              )}
            </form.AppField>
            {trainingBreak && (
              <div className="flex flex-wrap gap-4 pl-6">
                <form.AppField name="trainingBreak.from">{field => <field.TextField type="date" label="First day without training" />}</form.AppField>
                <form.AppField name="trainingBreak.to">{field => <field.TextField type="date" label="Last day without training" from={trainingBreak.from} />}</form.AppField>
              </div>
            )}
            <Folder
              title="Winter and summer"
              hint="Each season has its own start, trainings, place and players needed."
              label="Season"
              tabs={
                SEASONS.map(name => <Link key={name} to="/settings" search={previous => ({ ...previous, season: name })} replace resetScroll={false} {...folderTab(name === season)}>{SEASON_LABELS[name]}</Link>)
              }
            >
              {isInvalid(errors, [`seasons.${otherSeason}`]) && <Alert>{`Nothing can be saved yet, fix this season first: ${SEASON_LABELS[otherSeason]}`}</Alert>}
              <form.AppField name={`seasons.${season}.startDate`}>{field => <field.YearlyDateField label="Starts every year on" hint="The season runs until the other one starts." />}</form.AppField>
              <form.AppField key={`${season} practices`} name={`seasons.${season}.practices`} mode="array">
                {practices => (
                  <fieldset className="flex flex-col gap-3">
                    <legend className="mb-2 text-sm font-medium">Weekly trainings</legend>
                    {practices.state.value.map((_, index) => (
                      <div key={`practice-${String(index)}`} className="flex flex-wrap items-end gap-3">
                        <form.AppField name={`seasons.${season}.practices[${index}].day`}>{field => <field.WeekdayField label="Day" />}</form.AppField>
                        <form.AppField name={`seasons.${season}.practices[${index}].time`}>{field => <field.TimeField label="Start time" />}</form.AppField>
                        <Button variant="danger" size="sm" onClick={() => { practices.removeValue(index) }}>Remove</Button>
                      </div>
                    ))}
                    <practices.Errors />
                    <Button variant="outline" size="sm" className="self-start" onClick={() => { practices.pushValue({ day: 0, time: { hour: 19, minute: 0 } }) }}>
                      <Plus aria-hidden className="size-4" />
                      Add a weekly training
                    </Button>
                  </fieldset>
                )}
              </form.AppField>
              <form.AppField name={`seasons.${season}.location.name`}>{field => <field.TextField label="Place" />}</form.AppField>
              <form.AppField name={`seasons.${season}.location.url`}>{field => <field.TextField label="Map link" optional />}</form.AppField>
              <form.AppField name={`seasons.${season}.minAttendance`}>{field => <field.NumberField label="Players needed" hint="With fewer, the bot reminds the team, then alerts the trainers." />}</form.AppField>
              <form.AppField name={`seasons.${season}.throwingMinutesBefore`}>{field => <field.NumberField label="Throwing starts" unit="minutes before the training" hint="0 for no throwing." />}</form.AppField>
              <form.AppField name={`seasons.${season}.keyRequestEnabled`}>{field => <field.CheckboxField label="Ask who brings the hall key" />}</form.AppField>
            </Folder>
          </SettingsSection>
        </SettingsSections>
      </form.SavedForm>
    </form.AppForm>
  )
}
