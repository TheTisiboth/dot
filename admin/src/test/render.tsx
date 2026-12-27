import { RouterProvider, createMemoryHistory } from '@tanstack/react-router'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { type ApiClient, orpcFor } from '@/lib/orpc'
import { createAppRouter } from '@/app/router'
import { ATTENDANCE, BOT_SETTINGS, CATALOG, DRAFT, MEMBERS, type Me, OVERVIEW, PROGRESS, QUESTION, REQUESTS, TRAININGS, TRAINER_SETTINGS, USUAL, tournamentWith } from './fixtures'

// The library boundary: the stand-in implements only the procedures the pages call
export const clientWith = (me: () => Promise<Me>, procedures: Partial<Record<keyof ApiClient, unknown>> = {}) =>
  ({ me, overview: async () => OVERVIEW, trainings: async () => TRAININGS, monthTrainings: async () => [], sharedCalendarLink: async () => null, usualTraining: async () => USUAL, trainerSettings: async () => TRAINER_SETTINGS, botSettings: async () => BOT_SETTINGS, updateTrainerSettings: async () => TRAINER_SETTINGS, updateBotSettings: async () => BOT_SETTINGS, attendance: async () => ATTENDANCE, quizProgress: async () => PROGRESS, quizQuestions: async () => CATALOG, quizQuestion: async () => QUESTION, quizDraft: async () => DRAFT, quizRequests: async () => REQUESTS, tournaments: async () => [tournamentWith()], tournamentMembers: async () => MEMBERS, setAvailability: async () => ({ id: 1 }), setTournamentStatus: async () => ({ id: 1 }), removePickup: async () => ({ id: 1 }), submitQuizChange: async () => ({ applied: true }), removeMyQuizFlag: async () => ({ id: 'pick_up' }), ...procedures }) as unknown as ApiClient

export const renderAt = (client: ApiClient, path = '/') =>
  render(<RouterProvider router={createAppRouter(orpcFor(client), createMemoryHistory({ initialEntries: [path] }))} />)

/** Opens the select, or time picker, and picks the option named `option`. */
export const pick = async (select: HTMLElement, option: string | RegExp) => {
  fireEvent.click(select)
  fireEvent.click(await screen.findByRole('option', { name: option }))
}

/** Opens the date picker and picks `day`, YYYY-MM-DD, month by month from the one it opens on. */
export const pickDay = async (picker: HTMLElement, day: string) => {
  fireEvent.click(picker)
  const calendar = await screen.findByRole('dialog')
  const cell = () => calendar.querySelector(`[data-day="${day}"]:not([data-outside]) button`)
  const shown = calendar.querySelector('[data-day]:not([data-outside])')?.getAttribute('data-day') ?? day
  const step = within(calendar).getByRole('button', { name: day < shown ? /previous month/i : /next month/i })
  for (let month = 0; month < 24 && !cell(); month++) fireEvent.click(step)
  fireEvent.click(cell() ?? calendar)
}
