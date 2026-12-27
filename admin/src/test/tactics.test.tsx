import { ORPCError } from '@orpc/client'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { UPLOAD_MAX_MB } from '#contract'
import { SIDE_LABELS, TACTIC_MODE_LABELS } from '@/features/tactics/labels'
import { PLAYER, TRAINER, tacticWith } from './fixtures'
import { clientWith, enter, pick, renderAt } from './render'

const ADD = 'Add the tactic'
const LIST = '/tactics'
const PAGE = '/tactics/1'
const EDIT_PAGE = '/tactics/edit/1'
const ZONE = 'Force-right Zone'
const STACK = 'Vertical Stack'
const ADD_FILES = 'Add pictures or videos'
const VIDEO = '11111111-1111-1111-1111-111111111111.mp4'
const PICTURE = '22222222-2222-2222-2222-222222222222.png'

const tactics = async () => [
  tacticWith(),
  tacticWith({ id: 2, details: { title: STACK, side: 'offence', modes: ['indoor', 'outdoor'], summary: 'Line up in the middle', aliases: ['Vert'], roles: [], goals: [], links: [] } })
]
const titles = () => screen.queryAllByRole('heading', { level: 2 }).map(heading => heading.textContent)
const type = async (label: string | RegExp, value: string) => { await enter(screen.getByLabelText(label), value) }
const answering = (answer: () => Response) => {
  const fetched = vi.fn(async () => answer())
  vi.stubGlobal('fetch', fetched)
  return fetched
}
const pickFiles = async (...files: File[]) => { await userEvent.upload(await screen.findByLabelText(ADD_FILES), files) }

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('the search finds a tactic by its title, other names or roles; mode and side narrow it further', async () => {
  renderAt(clientWith(async () => PLAYER, { tactics }), LIST)
  await screen.findByText(ZONE)
  expect(titles()).toEqual([ZONE, STACK])

  await type('Search', 'vert')
  await waitFor(() => { expect(titles()).toEqual([STACK]) })
  await type('Search', 'loose wing')
  await waitFor(() => { expect(titles()).toEqual([ZONE]) })
  await type('Search', '')
  await pick(screen.getByRole('combobox', { name: 'Indoor / outdoor' }), TACTIC_MODE_LABELS.outdoor)
  await waitFor(() => { expect(titles()).toEqual([STACK]) })
  await pick(screen.getByRole('combobox', { name: 'Offence / defence' }), SIDE_LABELS.defence)
  await userEvent.click(await screen.findByRole('link', { name: 'Show all' }))
  await waitFor(() => { expect(titles()).toEqual([ZONE, STACK]) })
})

test('the page shows what is known: no empty goals, roles, links nor gallery', async () => {
  const { unmount } = renderAt(clientWith(async () => PLAYER, { tactics }), PAGE)
  await screen.findByRole('heading', { level: 1, name: ZONE })
  expect(titles()).toEqual(['How it works', 'Goals', 'Roles', 'Links'])
  unmount()

  renderAt(clientWith(async () => PLAYER, { tactics }), '/tactics/2')
  await screen.findByRole('heading', { level: 1, name: STACK })
  expect(titles()).toEqual(['How it works'])
  expect(screen.queryByRole('figure')).not.toBeInTheDocument()
})

test('the gallery shows the picture picked in place of the video', async () => {
  const media = [{ file: VIDEO, caption: 'Walkthrough' }, { file: PICTURE, caption: 'The trap' }]
  renderAt(clientWith(async () => PLAYER, { tactics: async () => [tacticWith({ details: { media } })] }), PAGE)
  const gallery = within(await screen.findByRole('figure'))
  expect(gallery.getByText('Walkthrough')).toBeInTheDocument()

  await userEvent.click(gallery.getByRole('button', { name: 'The trap' }))

  expect(gallery.getByRole('img', { name: 'The trap' })).toHaveAttribute('src', `/files/${PICTURE}`)
  expect(gallery.queryByText('Walkthrough')).not.toBeInTheDocument()
})

test('the gallery opens over the whole window where it was, a video too; the arrow keys go through it but not from inside a video, and closing stays on the last one', async () => {
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  const media = [{ file: VIDEO, caption: 'Walkthrough' }, { file: PICTURE, caption: 'The trap' }]
  renderAt(clientWith(async () => PLAYER, { tactics: async () => [tacticWith({ details: { media } })] }), PAGE)
  const video = await screen.findByLabelText<HTMLVideoElement>('Walkthrough', { selector: 'figure > div > video' })
  video.currentTime = 42

  await userEvent.click(screen.getByRole('button', { name: 'Full screen' }))
  const view = screen.getByRole('dialog', { name: ZONE })
  const large = within(view).getByLabelText('Walkthrough')
  expect(pause).toHaveBeenCalled()
  expect(large).toHaveAttribute('src', `/files/${VIDEO}#t=42`)

  // jsdom gives a video no focus
  fireEvent(large, new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
  expect(large).toBeInTheDocument()
  await userEvent.keyboard('{ArrowRight}')
  expect(within(view).getByRole('img', { name: 'The trap' })).toBeInTheDocument()

  await userEvent.click(within(view).getByRole('button', { name: 'Close' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('img', { name: 'The trap' }))
  expect(screen.getByRole('dialog')).toHaveTextContent('2 of 2')
})

test('only a trainer deletes a tactic, after a confirmation', async () => {
  const deleteTactic = vi.fn(async () => ({ id: 1 }))
  const { unmount } = renderAt(clientWith(async () => PLAYER, { tactics, deleteTactic }), PAGE)
  await screen.findByRole('link', { name: 'Edit' })
  expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
  unmount()

  renderAt(clientWith(async () => TRAINER, { tactics, deleteTactic }), PAGE)
  await userEvent.click(await screen.findByRole('button', { name: 'Delete' }))
  expect(deleteTactic).not.toHaveBeenCalled()
  await userEvent.click(within(screen.getByRole('region', { name: 'Delete the tactic' })).getByRole('button', { name: 'Delete the tactic' }))
  await screen.findByRole('link', { name: 'Add a tactic' })
  expect(deleteTactic).toHaveBeenCalledOnce()
})

test('a new tactic is sent with its roles and uploads, in order', async () => {
  const added: unknown[] = []
  const names = [VIDEO, PICTURE]
  answering(() => new Response(names.shift()))
  renderAt(clientWith(async () => PLAYER, { tactics, addTactic: async (input: unknown) => { added.push(input); return { id: 1, teamTold: 'told' } } }), '/tactics/new')
  await screen.findByLabelText('Title')
  await type('Title', ZONE)
  await userEvent.click(screen.getByRole('radio', { name: SIDE_LABELS.defence }))
  await userEvent.click(screen.getByRole('checkbox', { name: TACTIC_MODE_LABELS.indoor }))
  await type(/^Summary/, 'Trap them')
  await type(/^How it works/, 'Force right')
  await type(/^Goals/, 'Trap\nOverheads\n')
  for (const role of ['Mark', 'Deep']) {
    await userEvent.click(screen.getByRole('button', { name: 'Add a role' }))
    await enter(screen.getAllByLabelText('Role').at(-1) ?? document.body, role)
    await enter(screen.getAllByLabelText('What they do').at(-1) ?? document.body, `${role} job`)
  }
  await userEvent.click(screen.getByRole('button', { name: 'Move up' }))
  await pickFiles(new File(['film'], 'film.mp4', { type: 'video/mp4' }), new File(['pixels'], 'trap.png', { type: 'image/png' }))
  await waitFor(() => { expect(screen.getAllByLabelText('Caption (optional)')).toHaveLength(2) })
  await waitFor(() => { expect(screen.getByRole('button', { name: ADD })).toBeEnabled() })

  await userEvent.click(screen.getByRole('button', { name: ADD }))

  await waitFor(() => { expect(added).toHaveLength(1) })
  expect(added[0]).toMatchObject({
    title: ZONE, side: 'defence', modes: ['indoor'], goals: ['Trap', 'Overheads'], cover: null,
    roles: [{ name: 'Deep', job: 'Deep job' }, { name: 'Mark', job: 'Mark job' }], media: [{ file: VIDEO, caption: '' }, { file: PICTURE, caption: '' }]
  })
})

test('a file the server refuses says why and which; one too big is not even sent', async () => {
  const fetched = answering(() => new Response('only pictures', { status: 415 }))
  renderAt(clientWith(async () => PLAYER, { tactics }), EDIT_PAGE)

  await pickFiles(new File(['x'], 'plan.png', { type: 'image/png' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/plan\.png.*only pictures/)
  const big = new File(['x'], 'match.mp4', { type: 'video/mp4' })
  Object.defineProperty(big, 'size', { value: UPLOAD_MAX_MB * 1024 * 1024 + 1 })
  await pickFiles(big)

  await waitFor(() => { expect(screen.getByRole('alert')).toHaveTextContent(/match\.mp4.*too big/) })
  expect(fetched).toHaveBeenCalledOnce()
})

test('an edit starts from what is stored, and says when someone else was faster', async () => {
  const updateTactic = vi.fn(async () => { throw new ORPCError('BAD_REQUEST', { message: 'someone edited this tactic' }) })
  renderAt(clientWith(async () => PLAYER, { tactics, updateTactic }), EDIT_PAGE)
  expect(await screen.findByLabelText('Title')).toHaveValue(ZONE)
  await type('Title', 'Trap Zone')

  await userEvent.click(screen.getByRole('button', { name: 'Save' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('someone edited this tactic')
  expect(screen.getByLabelText('Title')).toHaveValue('Trap Zone')
})

test('a new tactic the team was not told of says so, and links to its page', async () => {
  renderAt(clientWith(async () => PLAYER, { tactics, addTactic: async () => ({ id: 1, teamTold: 'failed' }) }), '/tactics/new')
  await screen.findByLabelText('Title')
  await type('Title', ZONE)
  await userEvent.click(screen.getByRole('radio', { name: SIDE_LABELS.defence }))
  await userEvent.click(screen.getByRole('checkbox', { name: TACTIC_MODE_LABELS.indoor }))
  await type(/^Summary/, 'Trap them')
  await type(/^How it works/, 'Force right')

  await userEvent.click(screen.getByRole('button', { name: ADD }))

  expect(await screen.findByRole('alert')).toHaveTextContent(/could not post/)
  expect(screen.getByRole('link', { name: 'Open the tactic' })).toHaveAttribute('href', PAGE)
})

test('a tactic that is not there says so', async () => {
  renderAt(clientWith(async () => PLAYER, { tactics }), '/tactics/99')
  expect(await screen.findByText(/not there/)).toBeInTheDocument()
})
