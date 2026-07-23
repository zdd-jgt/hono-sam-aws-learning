import type { SQSBatchResponse, SQSEvent } from 'aws-lambda'

import { generateIntroduction } from './services/go-data-client'
import type { ProfileSavedEvent } from './services/profile-events'

export function parseProfileSavedEvent(body: string): ProfileSavedEvent {
  const value = JSON.parse(body) as Partial<ProfileSavedEvent>
  if (
    value.eventType !== 'profile.saved' ||
    !Number.isInteger(value.profileId) ||
    (value.profileId ?? 0) <= 0 ||
    typeof value.eventId !== 'string' ||
    typeof value.login !== 'string'
  ) {
    throw new Error('invalid profile.saved event')
  }
  return value as ProfileSavedEvent
}

export function createProfileEventHandler(
  // 异步 Worker 会自动重试，第一阶段固定走 stable，避免灰度故障放大重复副作用。
  generate: (profileId: number) => Promise<unknown> = (profileId) =>
    generateIntroduction(profileId, { forceDeployment: 'stable' }),
) {
  return async (event: SQSEvent): Promise<SQSBatchResponse> => {
    const batchItemFailures: SQSBatchResponse['batchItemFailures'] = []

    for (const record of event.Records) {
      try {
        // SNS 订阅开启 RawMessageDelivery，SQS body 就是事件 JSON。
        const message = parseProfileSavedEvent(record.body)
        await generate(message.profileId)
        console.info('profile introduction generated', {
          eventId: message.eventId,
          profileId: message.profileId,
        })
      } catch (error) {
        // 只返回失败的 messageId，成功消息不会被重复消费。
        console.error('profile event processing failed', {
          messageId: record.messageId,
          error: error instanceof Error ? error.message : 'unknown error',
        })
        batchItemFailures.push({ itemIdentifier: record.messageId })
      }
    }

    return { batchItemFailures }
  }
}

export const handler = createProfileEventHandler()
