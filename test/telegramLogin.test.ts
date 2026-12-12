import { test } from 'node:test'
import assert from 'node:assert/strict'
import { telegramBasic } from '#adapters/oidc/telegramLogin'

test('the token request sends the client secret as is, - and _ included', () => {
  const headers = new Headers()
  telegramBasic('ab-c_d')({ issuer: 'https://oauth.telegram.org' }, { client_id: '123' }, new URLSearchParams(), headers)
  const credentials = Buffer.from((headers.get('authorization') ?? '').replace(/^Basic /, ''), 'base64').toString()
  assert.equal(credentials, '123:ab-c_d')
})
