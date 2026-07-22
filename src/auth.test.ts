import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  createSessionToken,
  parseAuthSecret,
  verifyCredentials,
  verifySessionToken,
} from './services/auth'

const config = {
  username: 'admin',
  password: 'correct-password',
  sessionSecret: 'test-session-secret',
}

test('解析鉴权 Secret 并校验账号密码', () => {
  assert.deepEqual(parseAuthSecret(JSON.stringify(config)), config)
  assert.equal(verifyCredentials('admin', 'correct-password', config), true)
  assert.equal(verifyCredentials('admin', 'wrong-password', config), false)
})

test('会话 Token 可验证、篡改后失效并在过期后失效', () => {
  const now = 1_700_000_000_000
  const token = createSessionToken(config, now)

  assert.equal(verifySessionToken(token, config, now), true)
  assert.equal(verifySessionToken(`${token}x`, config, now), false)
  assert.equal(verifySessionToken(token, config, now + 8 * 60 * 60 * 1000), false)
})

test('鉴权 Secret 缺少字段时拒绝解析', () => {
  assert.throws(
    () => parseAuthSecret(JSON.stringify({ username: 'admin', password: 'x' })),
    /sessionSecret/,
  )
})
