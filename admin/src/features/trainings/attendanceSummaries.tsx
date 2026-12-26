import { WEEKDAYS, counted, formatPercent } from '@/lib/format'
import { type ApiOutputs } from '@/lib/orpc'

type Attendance = ApiOutputs['attendance']

export function TeamSummary({ average, byWeekday }: Attendance['summary']) {
  if (average === null) return null
  return (
    <ul className="flex flex-col gap-1">
      <li className="text-lg font-bold">{`${average.toFixed(1)} players on average`}</li>
      {byWeekday.map(({ weekday, trainings, average }) => <li key={weekday}>{`${WEEKDAYS[weekday]}: ${average.toFixed(1)} players on average (${counted(trainings, 'training')})`}</li>)}
    </ul>
  )
}

export function MySummary({ trainings, joined, byWeekday }: NonNullable<Attendance['mine']>) {
  if (trainings === 0) return <p className="font-medium">The bot has none of your 👍 for these trainings.</p>
  return (
    <ul className="flex flex-col gap-1">
      <li className="text-lg font-bold">{`You were in for ${joined} of ${counted(trainings, 'training')} (${formatPercent(joined / trainings)})`}</li>
      {byWeekday.map(({ weekday, trainings, joined }) => <li key={weekday}>{`${WEEKDAYS[weekday]}: ${joined} of ${trainings}`}</li>)}
    </ul>
  )
}
