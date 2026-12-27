import { composeStories } from '@storybook/react-vite'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { type ComponentType } from 'react'
import { expect, test } from 'vitest'
import { enter } from './render'

// Buttons shown for their look, which do nothing; and the carousel, whose row jsdom does not scroll (it has its own test)
const NOT_PRESSED = ['actionIcon', 'button', 'tooltip', 'carousel']

const storyFiles = import.meta.glob<Parameters<typeof composeStories>[0]>('../components/ui/*/*.stories.tsx', { eager: true })
// The library boundary: stories of any file, each a component that takes no props
const stories = Object.entries(storyFiles).flatMap(([path, file]) => Object.entries(composeStories(file) as Record<string, ComponentType>).map(([name, Story]) => [path.split('/').at(-1)?.replace('.stories.tsx', '') ?? '', name, Story] as const))

const page = () => document.body.innerHTML

/** Storybook gives a link that the router does not take its whole window. */
const follow = async (link: HTMLElement) => {
  if (link.getAttribute('target') === '_blank') return
  let taken = false
  window.addEventListener('click', event => { taken = event.defaultPrevented; event.preventDefault() }, { once: true })
  const before = page()
  await userEvent.click(link)
  expect(taken, 'the link leaves the story').toBe(true)
  if (link.getAttribute('aria-current') !== 'page') await waitFor(() => { expect(page()).not.toBe(before) })
}

const fill = async (field: HTMLElement) => {
  await enter(field, '7')
  expect(field).toHaveDisplayValue('7')
}

const check = async (box: HTMLElement) => {
  const { checked } = box as HTMLInputElement
  await userEvent.click(box)
  expect((box as HTMLInputElement).checked).toBe(box.getAttribute('type') === 'radio' || !checked)
}

/** Another option of a select, or another day of a calendar. */
const pickAnother = async (field: HTMLElement) => {
  // What was picked shows in the field, or next to it
  const before = document.body.textContent
  await userEvent.click(field)
  const calendar = screen.queryByRole('dialog')
  const others = calendar
    ? within(within(calendar).getByRole('grid')).getAllByRole('button').filter(day => !day.hasAttribute('disabled'))
    : screen.getAllByRole('option', { selected: false })
  await userEvent.click(others.at(-1) ?? expect.fail('nothing else to pick'))
  expect(document.body.textContent).not.toBe(before)
}

const press = async (button: HTMLElement) => {
  if (button.getAttribute('aria-pressed') === 'true') return
  const before = page()
  await userEvent.click(button)
  await waitFor(() => { expect(page()).not.toBe(before) })
}

const USES = { link: follow, textbox: fill, searchbox: fill, spinbutton: fill, checkbox: check, switch: check, radio: check, combobox: pickAnother, button: press }

test.each(stories)('all that can be used in the story %s %s answers', async (file, _, Story) => {
  for (const [role, use] of Object.entries(USES)) {
    if (role === 'button' && NOT_PRESSED.includes(file)) continue
    // Each in a story of its own: a use changes what is there
    for (let index = 0, count = 1; index < count; index++) {
      const { container, unmount } = render(<Story />)
      await waitFor(() => { expect(container).not.toBeEmptyDOMElement() })
      const all = screen.queryAllByRole(role).filter(element => !element.hasAttribute('disabled'))
      count = all.length
      if (all[index]) await use(all[index])
      unmount()
    }
  }
})
