import { RouterProvider, createMemoryHistory } from '@tanstack/react-router'
import { fireEvent, render, screen } from '@testing-library/react'
import { type ApiClient, orpcFor } from '@/orpc'
import { createAppRouter } from '@/router'
import { ATTENDANCE, BOT_SETTINGS, CATALOG, DRAFT, MEMBERS, type Me, OVERVIEW, PROGRESS, QUESTION, REQUESTS, TRAININGS, TRAINING_SETTINGS, USUAL, tournamentWith } from './fixtures'

// The library boundary: the stand-in implements only the procedures the pages call
export const clientWith = (me: () => Promise<Me>, procedures: Partial<Record<keyof ApiClient, unknown>> = {}) =>
  ({ me, overview: async () => OVERVIEW, trainings: async () => TRAININGS, monthTrainings: async () => [], sharedCalendarLink: async () => null, usualTraining: async () => USUAL, trainingSettings: async () => TRAINING_SETTINGS, botSettings: async () => BOT_SETTINGS, updateTrainingSettings: async () => TRAINING_SETTINGS, updateBotSettings: async () => BOT_SETTINGS, attendance: async () => ATTENDANCE, quizProgress: async () => PROGRESS, quizQuestions: async () => CATALOG, quizQuestion: async () => QUESTION, quizDraft: async () => DRAFT, quizRequests: async () => REQUESTS, tournaments: async () => [tournamentWith()], tournamentMembers: async () => MEMBERS, setAvailability: async () => ({ id: 1 }), setTournamentStatus: async () => ({ id: 1 }), removePickup: async () => ({ id: 1 }), submitQuizChange: async () => ({ applied: true }), ...procedures }) as unknown as ApiClient

export const renderAt = (client: ApiClient, path = '/') =>
  render(<RouterProvider router={createAppRouter(orpcFor(client), createMemoryHistory({ initialEntries: [path] }))} />)

/** Opens the select, or time picker, and picks the option named `option`. */
export const pick = async (select: HTMLElement, option: string | RegExp) => {
  fireEvent.click(select)
  fireEvent.click(await screen.findByRole('option', { name: option }))
}
