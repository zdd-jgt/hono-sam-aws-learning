import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  createProfileEventHandler,
  parseProfileSavedEvent,
} from './profile-event-worker'

function record(messageId: string, body: string) {
  return {
    messageId,
    body,
    eventSource: 'aws:sqs',
    eventSourceARN: 'arn:aws:sqs:local:queue',
    awsRegion: 'ap-northeast-1',
    attributes: {
      ApproximateReceiveCount: '1',
      SentTimestamp: '0',
      SenderId: 'test',
      ApproximateFirstReceiveTimestamp: '0',
    },
    messageAttributes: {},
    md5OfBody: 'test',
    receiptHandle: 'receipt',
  }
}

test('解析合法 profile.saved 事件并拒绝非法事件', () => {
  const valid = JSON.stringify({
    eventId: 'event-1',
    eventType: 'profile.saved',
    occurredAt: '2026-07-22T04:00:00.000Z',
    profileId: 42,
    login: 'octocat',
  })

  assert.equal(parseProfileSavedEvent(valid).profileId, 42)
  assert.throws(() => parseProfileSavedEvent('{"eventType":"unknown"}'), /invalid/)
})

test('Worker 只返回失败消息，成功消息不重试', async () => {
  const generated: number[] = []
  const handler = createProfileEventHandler(async (profileId) => {
    if (profileId === 2) throw new Error('generation failed')
    generated.push(profileId)
  })

  const body = (profileId: number) => JSON.stringify({
    eventId: `event-${profileId}`,
    eventType: 'profile.saved',
    occurredAt: '2026-07-22T04:00:00.000Z',
    profileId,
    login: `user-${profileId}`,
  })
  const result = await handler({
    Records: [record('message-1', body(1)), record('message-2', body(2))],
  })

  assert.deepEqual(generated, [1])
  assert.deepEqual(result, { batchItemFailures: [{ itemIdentifier: 'message-2' }] })
})
