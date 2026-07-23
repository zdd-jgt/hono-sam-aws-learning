import { randomUUID } from 'node:crypto'

import { PublishCommand, SNSClient } from '@aws-sdk/client-sns'

import type { Profile } from './go-data-client'

export type ProfileSavedEvent = {
  eventId: string
  eventType: 'profile.saved'
  occurredAt: string
  profileId: number
  login: string
}

let snsClient: SNSClient | undefined

export function buildProfileSavedEvent(
  profile: Pick<Profile, 'id' | 'login'>,
  now = new Date(),
): ProfileSavedEvent {
  return {
    eventId: randomUUID(),
    eventType: 'profile.saved',
    occurredAt: now.toISOString(),
    profileId: profile.id,
    login: profile.login,
  }
}

export async function publishProfileSavedEvent(profile: Pick<Profile, 'id' | 'login'>) {
  const topicArn = process.env.PROFILE_EVENTS_TOPIC_ARN?.trim()
  if (!topicArn) {
    // 本地默认不连 AWS，仍可正常保存 Profile。
    return false
  }

  snsClient ??= new SNSClient({})
  await snsClient.send(new PublishCommand({
    TopicArn: topicArn,
    Message: JSON.stringify(buildProfileSavedEvent(profile)),
    MessageAttributes: {
      eventType: {
        DataType: 'String',
        StringValue: 'profile.saved',
      },
    },
  }))
  return true
}
