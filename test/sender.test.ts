import '#test/helpers/testEnv'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { type Api, GrammyError, InputFile } from 'grammy'
import { senderFor } from '#adapters/telegram/sender'

const TOPIC = { chatId: '-100', threadId: 7 }

/** Records each Bot API call with its arguments; `rejectParse` makes the next sendMessage fail as unparsable HTML. */
const makeApi = ({ rejectParse = false, editError = '', unpinError = undefined as Error | undefined } = {}) => {
  const calls: Array<{ method: string; args: unknown[] }> = []
  let rejecting = rejectParse
  const record = (method: string) => async (...args: unknown[]) => {
    if (method === 'sendMessage' && rejecting) {
      rejecting = false
      const description = "Bad Request: can't parse entities"
      throw new GrammyError(description, { ok: false, error_code: 400, description }, 'sendMessage', {})
    }
    if (method === 'editMessageText' && editError) throw new GrammyError(editError, { ok: false, error_code: 400, description: editError }, method, {})
    if (method === 'unpinChatMessage' && unpinError) throw unpinError
    calls.push({ method, args })
    return { message_id: 40 + calls.length, ...(method === 'sendPoll' && { poll: { id: 'p1' } }) }
  }
  // The library boundary: the fake implements only the send methods
  const api = { sendMessage: record('sendMessage'), sendPhoto: record('sendPhoto'), sendPoll: record('sendPoll'), editMessageText: record('editMessageText'), pinChatMessage: record('pinChatMessage'), unpinChatMessage: record('unpinChatMessage') } as unknown as Api
  return { api, calls }
}

test('text goes as HTML to the topic, replying, without link preview when asked, and resolves to the message id', async () => {
  const { api, calls } = makeApi()

  const id = await senderFor(api)(TOPIC).text('<b>hi</b>', { replyTo: 3, linkPreview: false })

  assert.equal(id, 41)
  assert.deepEqual(calls, [{
    method: 'sendMessage',
    args: ['-100', '<b>hi</b>', { parse_mode: 'HTML', message_thread_id: 7, reply_to_message_id: 3, link_preview_options: { is_disabled: true } }]
  }])
})

test('a reply to a message that may be gone asks Telegram to send it all the same', async () => {
  const { api, calls } = makeApi()

  await senderFor(api)(TOPIC).text('hi', { replyIfThere: 3 })

  assert.deepEqual(calls, [{ method: 'sendMessage', args: ['-100', 'hi', { parse_mode: 'HTML', message_thread_id: 7, reply_parameters: { message_id: 3, allow_sending_without_reply: true } }] }])
})

test('text Telegram cannot parse is replaced by its fallback, same options', async () => {
  const { api, calls } = makeApi({ rejectParse: true })

  await senderFor(api)(TOPIC).text('<b>broken', { fallback: 'template' })

  assert.deepEqual(calls, [{ method: 'sendMessage', args: ['-100', 'template', { parse_mode: 'HTML', message_thread_id: 7 }] }])
})

test('a parse error without fallback is thrown', async () => {
  const { api } = makeApi({ rejectParse: true })

  await assert.rejects(senderFor(api)(TOPIC).text('<b>broken'), GrammyError)
})

test('plain text has no parse mode, and no topic or reply options when there are none', async () => {
  const { api, calls } = makeApi()

  await senderFor(api)({ chatId: '-100' }).plain('a < b')

  assert.deepEqual(calls, [{ method: 'sendMessage', args: ['-100', 'a < b', {}] }])
})

test('photo sends the local file with an HTML caption behind a spoiler', async () => {
  const { api, calls } = makeApi()

  await senderFor(api)(TOPIC).photo('img.png', { caption: '<b>A</b>', spoiler: true, replyTo: 3 })

  const [{ method, args: [chatId, file, options] }] = calls
  assert.equal(method, 'sendPhoto')
  assert.equal(chatId, '-100')
  assert.ok(file instanceof InputFile)
  assert.deepEqual(options, { message_thread_id: 7, reply_to_message_id: 3, caption: '<b>A</b>', parse_mode: 'HTML', has_spoiler: true })
})

test('poll is an anonymous quiz pointing at the right option, with its buttons', async () => {
  const { api, calls } = makeApi()
  const buttons = { inline_keyboard: [[{ text: 'Flag', callback_data: 'flag' }]] }

  assert.deepEqual(await senderFor(api)(TOPIC).poll('Q?', ['a', 'b'], { correctOptionId: 1, replyTo: 3, buttons }), { messageId: 41, pollId: 'p1' })

  assert.deepEqual(calls, [{
    method: 'sendPoll',
    args: ['-100', 'Q?', ['a', 'b'], { message_thread_id: 7, reply_to_message_id: 3, is_anonymous: true, type: 'quiz', correct_option_ids: [1], reply_markup: buttons }]
  }])
})

test('an edit replaces the text and the buttons; one that changes nothing is no error, any other failure is', async () => {
  const { api, calls } = makeApi()
  const buttons = { inline_keyboard: [[{ text: 'In', callback_data: 'x' }]] }

  await senderFor(api)(TOPIC).edit(5, '<b>hi</b>', { linkPreview: false, buttons })

  assert.deepEqual(calls, [{ method: 'editMessageText', args: ['-100', 5, '<b>hi</b>', { parse_mode: 'HTML', link_preview_options: { is_disabled: true }, reply_markup: buttons }] }])
  await senderFor(makeApi({ editError: 'Bad Request: message is not modified' }).api)(TOPIC).edit(5, 'hi')
  await assert.rejects(senderFor(makeApi({ editError: 'Bad Request: message to edit not found' }).api)(TOPIC).edit(5, 'hi'), /not found/)
})

test('a pin notifies nobody; an unpin Telegram refuses is given up, one it never got is an error', async () => {
  const { api, calls } = makeApi()
  await senderFor(api)(TOPIC).pin(5)
  assert.deepEqual(calls, [{ method: 'pinChatMessage', args: ['-100', 5, { disable_notification: true }] }])

  const description = 'Bad Request: message to unpin not found'
  await senderFor(makeApi({ unpinError: new GrammyError(description, { ok: false, error_code: 400, description }, 'unpinChatMessage', {}) }).api)(TOPIC).unpin(5)
  await assert.rejects(senderFor(makeApi({ unpinError: new Error('Telegram is down') }).api)(TOPIC).unpin(5), /down/)
})
