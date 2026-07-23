import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  buildProfileSavedEvent,
  publishProfileSavedEvent,
} from './services/profile-events'

const profile = { id: 42, login: 'octocat' }

test('构造稳定的 profile.saved 事件', () => {
  const occurredAt = new Date('2026-07-22T04:00:00.000Z')
  const event = buildProfileSavedEvent(profile, occurredAt)

  assert.equal(event.eventType, 'profile.saved')
  assert.equal(event.profileId, 42)
  assert.equal(event.login, 'octocat')
  assert.equal(event.occurredAt, occurredAt.toISOString())
  assert.match(event.eventId, /^[0-9a-f-]{36}$/)
})

test('本地没有 Topic ARN 时不连接 AWS', async () => {
  const previous = process.env.PROFILE_EVENTS_TOPIC_ARN
  delete process.env.PROFILE_EVENTS_TOPIC_ARN
  try {
    assert.equal(await publishProfileSavedEvent(profile), false)
  } finally {
    if (previous === undefined) delete process.env.PROFILE_EVENTS_TOPIC_ARN
    else process.env.PROFILE_EVENTS_TOPIC_ARN = previous
  }
})
