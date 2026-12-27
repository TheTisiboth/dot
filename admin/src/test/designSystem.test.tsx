import { composeStories } from '@storybook/react-vite'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { type ComponentType } from 'react'
import { expect, test } from 'vitest'
import * as carouselStories from '@/components/ui/carousel.stories'
import * as datePickerStories from '@/components/ui/datePicker.stories'
import * as fullScreenStories from '@/components/ui/fullScreen.stories'
import * as selectStories from '@/components/ui/select.stories'
import * as timePickerStories from '@/components/ui/timePicker.stories'
import * as yearlyDatePickerStories from '@/components/ui/yearlyDatePicker.stories'
import { pick } from './render'

const components = Object.keys(import.meta.glob(['../components/ui/*.tsx', '!../components/ui/*.stories.tsx']))
const storyFiles = import.meta.glob<Parameters<typeof composeStories>[0]>('../components/ui/*.stories.tsx', { eager: true })

test('every component of the design system has its stories (DOT-017)', () => {
  expect(components.filter(path => !(path.replace(/\.tsx$/, '.stories.tsx') in storyFiles))).toEqual([])
})

// The library boundary: stories of any file, typed by none, each a component that takes no props
const stories = Object.entries(storyFiles).flatMap(([path, file]) => Object.entries(composeStories(file) as Record<string, ComponentType>).map(([name, Story]) => [`${path.split('/').at(-1)} ${name}`, Story] as const))

test.each(stories)('the story %s renders', (_, Story) => {
  expect(() => render(<Story />)).not.toThrow()
})

const { Default: LongCarousel, Few } = composeStories(carouselStories)
const { Several, Alone } = composeStories(fullScreenStories)
const { WithBlankOption } = composeStories(selectStories)
const { OffTheQuarters } = composeStories(timePickerStories)
const { Clearable } = composeStories(datePickerStories)
const { EveryYear } = composeStories(yearlyDatePickerStories)

test('a full-screen view turns with its buttons or the arrow keys, round past either end, and closes', async () => {
  render(<Several />)
  await userEvent.click(screen.getByRole('button', { name: 'Open' }))
  const view = screen.getByRole('dialog', { name: 'Numbers' })
  expect(view).toHaveFocus()
  expect(view).toHaveTextContent('1 of 3')

  await userEvent.keyboard('{ArrowLeft}')
  expect(view).toHaveTextContent('3 of 3')
  await userEvent.keyboard('{ArrowRight}')
  expect(view).toHaveTextContent('1 of 3')
  await userEvent.click(screen.getByRole('button', { name: 'Next' }))
  expect(view).toHaveTextContent('2 of 3')
  await userEvent.click(screen.getByRole('button', { name: 'Previous' }))
  expect(view).toHaveTextContent('1 of 3')

  await userEvent.click(screen.getByRole('button', { name: 'Close' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('a full-screen view of a single thing has no arrows', async () => {
  render(<Alone />)
  await userEvent.click(screen.getByRole('button', { name: 'Open' }))

  expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument()
})

test('a select shows the option picked, the blank one too', async () => {
  render(<WithBlankOption />)
  const select = screen.getByRole('combobox', { name: 'Surface' })

  await pick(select, 'Sand')
  expect(select).toHaveTextContent('Sand')
  await pick(select, 'Not known yet')
  expect(select).toHaveTextContent('Not known yet')
})

test('a time saved off the quarters of an hour stays among them, in order', async () => {
  render(<OffTheQuarters />)

  await userEvent.click(screen.getByRole('combobox', { name: 'Start time' }))
  const times = (await screen.findAllByRole('option')).map(option => option.textContent)
  expect(times.slice(times.indexOf('20:00'), times.indexOf('20:00') + 3)).toEqual(['20:00', '20:05', '20:15'])
})

test('a day is picked in the calendar, and cleared when it may be', async () => {
  render(<Clearable />)
  const picker = screen.getByRole('combobox', { name: 'First day' })
  const shown = picker.textContent

  await userEvent.click(picker)
  const calendar = within(await screen.findByRole('dialog'))
  await userEvent.click(calendar.getByRole('button', { name: /^14 Mar/ }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(picker.textContent).not.toBe(shown)

  await userEvent.click(picker)
  await userEvent.click(await screen.findByRole('button', { name: 'Clear' }))
  expect(picker).toHaveTextContent(/pick a day/i)
})

test('a yearly date has no year to pick, and no 29 February', async () => {
  render(<EveryYear />)

  await userEvent.click(screen.getByRole('combobox', { name: 'Starts every year on' }))
  const calendar = within(await screen.findByRole('dialog'))
  for (let month = 10; month > 2; month--) await userEvent.click(calendar.getByRole('button', { name: /previous month/i }))
  expect(calendar.getByRole('grid', { name: 'February' })).toBeInTheDocument()
  expect(calendar.queryByText(/20\d\d/)).not.toBeInTheDocument()
  expect(calendar.queryByRole('button', { name: '29 February' })).not.toBeInTheDocument()
})

test('the arrows of a carousel turn its row a page, each off at its end; there are none when all fits', async () => {
  const { unmount } = render(<LongCarousel />)
  const row = screen.getByRole('list')
  // jsdom lays nothing out, nor tells of a scroll
  Object.defineProperties(row, { clientWidth: { value: 400 }, scrollWidth: { value: 1000 } })
  const arrow = (name: string) => screen.getByRole('button', { name })
  const scrollTo = (left: number) => { row.scrollLeft = left; fireEvent.scroll(row) }
  expect(arrow('Previous')).toBeDisabled()

  await userEvent.click(arrow('Next'))
  expect(row.scrollLeft).toBe(400)
  fireEvent.scroll(row)
  expect(arrow('Previous')).toBeEnabled()
  expect(arrow('Next')).toBeEnabled()
  scrollTo(600)
  expect(arrow('Next')).toBeDisabled()
  unmount()

  render(<Few />)
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
})
