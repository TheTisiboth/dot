import { readFileSync } from 'node:fs'
import { ORPCError } from '@orpc/client'
import { composeStories } from '@storybook/react-vite'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import axe from 'axe-core'
import { type ComponentType } from 'react'
import { expect, test } from 'vitest'
import * as panelStories from '@/components/ui/panel.stories'
import { ADMIN, QUESTION, QUESTION_PAGE, tacticWith } from './fixtures'
import { clientWith, renderAt } from './render'

/** What breaks DOT-018, but for the contrast: jsdom draws nothing. */
const violations = async (element: Element, off: string[] = []) => {
  const { violations } = await axe.run(element, { rules: Object.fromEntries(['color-contrast', ...off].map(rule => [rule, { enabled: false }])) })
  return violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ html }) => html).join(' ')}`)
}

const PAGES = ['/', '/calendar', '/trainings', '/tournaments', '/tournaments/1', '/tournaments/new', '/tournaments/edit/1', '/tactics', '/tactics/1', '/tactics/new', '/tactics/edit/1', '/stats', '/stats?tab=quiz', '/quiz', QUESTION_PAGE, '/quiz/new', '/requests', '/settings?section=trainings', '/settings?section=season', '/nowhere']

test.each(PAGES)('the page %s is accessible, and named in the browser tab', async path => {
  document.title = ''
  renderAt(clientWith(async () => ADMIN, { tactics: async () => [tacticWith()], quizQuestion: async () => ({ ...QUESTION, flags: [{ reason: 'typo', flaggedAt: new Date(2027, 4, 7), mine: true }] }), reviewQuizRequest: async () => ({ status: 'approved' }) }), path)
  const title = await screen.findByRole('heading', { level: 1 })

  expect(document.title).toContain(title.textContent)
  expect(await violations(document.body)).toEqual([])
})

test('the login page is accessible', async () => {
  renderAt(clientWith(async () => { throw new ORPCError('UNAUTHORIZED') }))
  await screen.findByRole('link', { name: /log in/i })

  expect(await violations(document.body)).toEqual([])
})

const storyFiles = import.meta.glob<Parameters<typeof composeStories>[0]>('../components/ui/*.stories.tsx', { eager: true })
// The library boundary: stories of any file, each a component that takes no props
const stories = Object.entries(storyFiles).flatMap(([path, file]) => Object.entries(composeStories(file) as Record<string, ComponentType>).map(([name, Story]) => [`${path.split('/').at(-1)} ${name}`, Story] as const))

test.each(stories)('the story %s is accessible', async (_, Story) => {
  const { container } = render(<Story />)
  // Those with links show once their router is ready
  await waitFor(() => { expect(container).not.toBeEmptyDOMElement() })

  // A component alone is in no page
  expect(await violations(container, ['region', 'heading-order', 'page-has-heading-one'])).toEqual([])
})

const css = readFileSync('src/index.css', 'utf8')
const colorOf = (token: string): string => {
  const value = new RegExp(`--${token}: ([^;]+);`).exec(css)?.[1] ?? ''
  const other = /^var\(--(.+)\)$/.exec(value)?.[1]
  return other ? colorOf(other) : value.replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3')
}
const luminance = (color: string) => {
  const [red, green, blue] = [1, 3, 5].map(at => parseInt(color.slice(at, at + 2), 16) / 255).map(part => part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4)
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}
const contrast = (one: string, other: string) => {
  const [dark, light] = [luminance(colorOf(one)), luminance(colorOf(other))].sort((a, b) => a - b)
  return (light + 0.05) / (dark + 0.05)
}
const PAPERS = ['card', 'field', 'muted', 'success-soft', 'warning-soft']

test.each([
  ...PAPERS.flatMap(paper => [['foreground', paper, 4.5], ['muted-foreground', paper, 4.5], ['control', paper, 3], ['ring', paper, 3]] as const),
  ...['status-neutral', 'status-success', 'status-danger', 'tram'].flatMap(fill => [['ink', fill, 4.5], [fill, 'primary', 3]] as const),
  ['on-ground', 'primary', 4.5], ['on-ground-muted', 'primary', 4.5], ['tram', 'ink', 3],
  ['primary-foreground', 'primary', 4.5], ['ink', 'tram-light', 4.5], ['success', 'success-soft', 4.5], ['warning', 'warning-soft', 4.5], ['danger', 'danger-soft', 4.5], ['danger', 'card', 4.5], ['danger', 'field', 4.5],
  ['chart-quiz', 'card', 3], ['chart-absent', 'card', 3]
] as const)('%s is seen on %s, %d to 1', (color, paper, least) => {
  expect(contrast(color, paper)).toBeGreaterThanOrEqual(least)
})

const { Default: Deletion } = composeStories(panelStories)

test('a panel takes the focus as it opens, and gives it back to its button as it closes', () => {
  render(<Deletion />)
  const opener = screen.getByRole('button', { name: 'Delete' })
  opener.focus()
  fireEvent.click(opener)
  expect(screen.getByRole('region', { name: 'Delete' })).toHaveFocus()

  screen.getByRole('button', { name: 'Back' }).focus()
  fireEvent.click(screen.getByRole('button', { name: 'Back' }))
  expect(opener).toHaveFocus()
})

test('the first link of a page skips the menu', async () => {
  const { container } = renderAt(clientWith(async () => ADMIN))
  await screen.findByRole('heading', { level: 1 })

  const target = screen.getAllByRole('link')[0].getAttribute('href') ?? ''
  expect(container.querySelector(target)?.tagName).toBe('MAIN')
})

test('a field refused is said to be invalid, and why', async () => {
  renderAt(clientWith(async () => ADMIN), '/tournaments/new')
  fireEvent.click(await screen.findByRole('button', { name: 'Add the tournament' }))

  expect((await screen.findAllByRole('alert')).length).toBeGreaterThan(0)
  expect(screen.getByRole('textbox', { name: /^Name/ })).toBeInvalid()
  expect(screen.getByRole('textbox', { name: /^Map link/ })).toBeValid()
})
