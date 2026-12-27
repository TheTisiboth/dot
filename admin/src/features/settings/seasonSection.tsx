import { useStore } from '@tanstack/react-form'
import { Link } from '@tanstack/react-router'
import { Alert } from '@/components/ui/feedback/alert'
import { CheckboxLine } from '@/components/ui/forms/checkbox'
import { TabbedSection, sectionTab } from '@/components/ui/layout/tabbedSection'
import { withForm } from '@/components/ui/forms/form'
import { SEASONS, SEASON_LABELS, type Season, seasonSummary } from './season'
import { SeasonFields } from './seasonFields'
import { type SectionName, isInvalid } from './sections'
import { SettingsSection } from './settingsSection'
import { trainerForm } from './trainerForm'

/** The days without trainings, if any. */
const BreakFields = withForm({
  ...trainerForm,
  render: function BreakFields({ form }) {
    const trainingBreak = useStore(form.store, ({ values }) => values.trainingBreak)
    return (
      <>
        <form.AppField name="trainingBreak">
          {field => (
            <CheckboxLine
              label="No trainings between two dates"
              hint="For holidays: nothing is planned or announced on those days."
              checked={field.state.value !== undefined}
              onChange={event => { field.handleChange(event.target.checked ? { from: '', to: '' } : undefined) }}
            />
          )}
        </form.AppField>
        {trainingBreak && (
          <div className="flex flex-wrap gap-4 pl-6">
            <form.AppField name="trainingBreak.from">{field => <field.DateField label="First day without training" />}</form.AppField>
            <form.AppField name="trainingBreak.to">{field => <field.DateField label="Last day without training" from={trainingBreak.from} />}</form.AppField>
          </div>
        )}
      </>
    )
  }
})

const tabsWith = (shown: Season) => SEASONS.map(name => (
  <Link key={name} to="/settings" search={previous => ({ ...previous, season: name })} replace resetScroll={false} {...sectionTab(name === shown)}>{SEASON_LABELS[name]}</Link>
))

/** When the trainings are; `season` is the one whose settings show. */
export const SeasonSection = withForm({
  ...trainerForm,
  props: { opened: undefined as SectionName | undefined, season: 'winter' as Season },
  render: function SeasonSection({ form, opened, season }) {
    const seasons = useStore(form.store, ({ values }) => values.seasons)
    const trainingBreak = useStore(form.store, ({ values }) => values.trainingBreak)
    const errors = useStore(form.store, state => state.errors)
    const otherSeason = season === 'winter' ? 'summer' : 'winter'
    return (
      <SettingsSection
        title="Season schedule"
        name="season"
        opened={opened}
        invalid={isInvalid(errors, ['seasons', 'trainingBreak'])}
        summary={seasonSummary({ seasons, trainingBreak })}
      >
        <BreakFields form={form} />
        <TabbedSection title="Winter and summer" hint="Each season has its own start, trainings, place and players needed." label="Season" tabs={tabsWith(season)}>
          {isInvalid(errors, [`seasons.${otherSeason}`]) && <Alert>{`Nothing can be saved yet, fix this season first: ${SEASON_LABELS[otherSeason]}`}</Alert>}
          <SeasonFields form={form} season={season} />
        </TabbedSection>
      </SettingsSection>
    )
  }
})
