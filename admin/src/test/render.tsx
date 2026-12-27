import { RouterProvider, createMemoryHistory } from '@tanstack/react-router'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { dayStart, formatWholeDay } from '@/lib/format'
import { type ApiClient, orpcFor } from '@/lib/orpc'
import { createAppRouter } from '@/app/router'
import { ATTENDANCE, BOT_SETTINGS, CATALOG, DRAFT, MEMBERS, type Me, OVERVIEW, PROGRESS, QUESTION, REQUESTS, TRAININGS, TRAINER_SETTINGS, USUAL, tournamentWith } from './fixtures'

// The library boundary: the stand-in implements only the procedures the pages call
export const clientWith = (me: () => Promise<Me>, procedures: Partial<Record<keyof ApiClient, unknown>> = {}) =>
  ({ me, overview: async () => OVERVIEW, trainings: async () => TRAININGS, monthTrainings: async () => [], sharedCalendarLink: async () => null, usualTraining: async () => USUAL, trainerSettings: async () => TRAINER_SETTINGS, botSettings: async () => BOT_SETTINGS, updateTrainerSettings: async () => TRAINER_SETTINGS, updateBotSettings: async () => BOT_SETTINGS, attendance: async () => ATTENDANCE, quizProgress: async () => PROGRESS, quizQuestions: async () => CATALOG, quizQuestion: async () => QUESTION, quizDraft: async () => DRAFT, quizRequests: async () => REQUESTS, tournaments: async () => [tournamentWith()], tournamentMembers: async () => MEMBERS, setAvailability: async () => ({ id: 1 }), setTournamentStatus: async () => ({ id: 1 }), removePickup: async () => ({ id: 1 }), submitQuizChange: async () => ({ applied: true }), removeMyQuizFlag: async () => ({ id: 'pick_up' }), ...procedures }) as unknown as ApiClient

export const renderAt = (client: ApiClient, path = '/') =>
  render(<RouterProvider router={createAppRouter(orpcFor(client), createMemoryHistory({ initialEntries: [path] }))} />)

/** Replaces what is in the `field` by `value`, at once, as from the clipboard. */
export const enter = async (field: HTMLElement, value: string) => {
  await userEvent.clear(field)
  if (value !== '') await userEvent.paste(value)
}

/** Opens the select, or time picker, and picks the option named `option`. */
export const pick = async (select: HTMLElement, option: string | RegExp) => {
  await userEvent.click(select)
  await userEvent.click(await screen.findByRole('option', { name: option }))
}

/** The button of `day`, YYYY-MM-DD, in an open calendar; null while it shows another month. */
export const dayButton = (calendar: HTMLElement, day: string) => within(calendar).queryByRole('button', { name: formatWholeDay(dayStart(day)) })

/** Opens the date picker and picks `day`, YYYY-MM-DD, month by month from the one it opens on. */
export const pickDay = async (picker: HTMLElement, day: string) => {
  await userEvent.click(picker)
  const calendar = await screen.findByRole('dialog')
  const firstShown = new Date(`1 ${within(calendar).getByRole('grid').getAttribute('aria-label') ?? ''}`)
  const step = within(calendar).getByRole('button', { name: dayStart(day) < firstShown ? /previous month/i : /next month/i })
  for (let month = 0; month < 24 && !dayButton(calendar, day); month++) await userEvent.click(step)
  await userEvent.click(dayButton(calendar, day) ?? calendar)
}
