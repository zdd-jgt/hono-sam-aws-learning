import { Hono } from "hono";
import {
  createProfile,
  deleteProfile,
  generateIntroduction,
  getProfile,
  GoDataServiceError,
  listProfiles,
  updateProfile,
  upsertGitHubProfile,
} from './services/go-data-client'
import {
  clearSessionCookie,
  createSessionToken,
  getAuthConfig,
  getAuthenticatedUsername,
  requireAuthentication,
  setSessionCookie,
  verifyCredentials,
} from './services/auth'
import { publishProfileSavedEvent } from './services/profile-events'

// app.ts 只负责“这个应用有哪些接口”。
// 它不关心自己运行在本地，还是运行在 AWS Lambda。
const app = new Hono()

// API Gateway 的 ANY 代理路由会把浏览器的 OPTIONS 预检请求转发给 Hono。
// 这里只返回成功状态；允许的 Origin、Method 和 Header 仍由 API Gateway 统一控制。
app.options('*', (c) => c.body(null, 204))

app.post('/auth/login', async (c) => {
  try {
    const body = await c.req.json<{ username?: string; password?: string }>()
    const config = await getAuthConfig()
    if (!verifyCredentials(body.username ?? '', body.password ?? '', config)) {
      return c.json({ error: '用户名或密码错误' }, 401)
    }

    setSessionCookie(c, createSessionToken(config))
    return c.json({ authenticated: true, username: config.username })
  } catch (error) {
    console.error('login failed', error)
    return c.json({ error: '登录服务不可用' }, 503)
  }
})

app.get('/auth/session', async (c) => {
  try {
    const username = await getAuthenticatedUsername(c)
    return c.json({ authenticated: Boolean(username), username })
  } catch (error) {
    console.error('session check failed', error)
    return c.json({ error: '登录服务不可用' }, 503)
  }
})

app.post('/auth/logout', (c) => {
  clearSessionCookie(c)
  return c.json({ authenticated: false })
})

// 只保留健康检查和登录接口公开，用户数据接口必须先登录。
app.use('/github/profile', requireAuthentication)
app.use('/profiles', requireAuthentication)
app.use('/profiles/*', requireAuthentication)

// 所有数据库操作都由 Go 服务完成。
// Hono 只保留公网 API、GitHub 调用和请求编排，不再导入 Drizzle 数据库客户端。
function goDataErrorResponse(error: unknown) {
  if (error instanceof GoDataServiceError) {
    return Response.json({ error: error.message }, { status: error.status })
  }

  console.error('unexpected Go data service error', error)
  return Response.json({ error: 'unexpected server error' }, { status: 500 })
}

async function queueProfileSavedEvent(profile: Awaited<ReturnType<typeof getProfile>>) {
  try {
    return await publishProfileSavedEvent(profile)
  } catch (error) {
    // 异步介绍生成失败不影响主流程保存，失败消息由监控和 DLQ 跟进。
    console.error('failed to publish profile.saved event', {
      profileId: profile.id,
      error: error instanceof Error ? error.message : 'unknown error',
    })
    return false
  }
}

app.get("/health", (c) => {
    return c.json({ok: true})
})

app.get('/', (c) => {
  return c.html(`
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>GitHub Profile Saver</title>
    <style>
      body {
        font-family: Arial, sans-serif;
        max-width: 720px;
        margin: 40px auto;
        padding: 0 20px;
        line-height: 1.6;
      }

      label {
        display: block;
        margin-bottom: 8px;
        font-weight: bold;
      }

      input {
        width: 100%;
        box-sizing: border-box;
        padding: 10px;
        font-size: 16px;
        margin-bottom: 12px;
      }

      button {
        padding: 10px 16px;
        font-size: 16px;
        cursor: pointer;
      }

      .toolbar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        margin-top: 32px;
      }

      .profile-list {
        display: grid;
        gap: 12px;
        margin-top: 12px;
      }

      .profile-item {
        display: grid;
        grid-template-columns: 56px 1fr auto;
        gap: 12px;
        align-items: center;
        border: 1px solid #ddd;
        border-radius: 8px;
        padding: 12px;
      }

      .profile-item img {
        width: 48px;
        height: 48px;
        border-radius: 50%;
        background: #eee;
      }

      .profile-name {
        font-weight: bold;
      }

      .profile-login {
        color: #555;
        font-size: 14px;
      }

      .profile-actions {
        display: flex;
        gap: 8px;
      }

      .profile-actions button {
        font-size: 14px;
        padding: 8px 12px;
      }

      .empty {
        color: #666;
        border: 1px dashed #ccc;
        border-radius: 8px;
        padding: 16px;
      }

      pre {
        background: #f4f4f4;
        padding: 16px;
        overflow: auto;
      }

      .error {
        color: #b00020;
      }
    </style>
  </head>
  <body>
    <h1>GitHub Profile Saver</h1>

    <form id="profile-form">
      <label for="token">GitHub Personal Access Token</label>
      <input id="token" name="token" type="password" placeholder="输入你的 GitHub Token" />
      <button type="submit">获取并保存</button>
    </form>

    <h2>返回结果</h2>
    <pre id="result">等待提交...</pre>

    <div class="toolbar">
      <h2>数据库用户列表</h2>
      <button id="refresh-button" type="button">刷新列表</button>
    </div>
    <div id="profile-list" class="profile-list">
      <div class="empty">加载中...</div>
    </div>

    <script>
      const form = document.getElementById('profile-form')
      const tokenInput = document.getElementById('token')
      const result = document.getElementById('result')
      const profileList = document.getElementById('profile-list')
      const refreshButton = document.getElementById('refresh-button')

      function showMessage(message, isError = false) {
        result.textContent = message
        result.className = isError ? 'error' : ''
      }

      function createProfileItem(profile) {
        const item = document.createElement('div')
        item.className = 'profile-item'

        const avatar = document.createElement('img')
        avatar.src = profile.avatarUrl || ''
        avatar.alt = profile.login + ' avatar'

        const info = document.createElement('div')
        const name = document.createElement('div')
        name.className = 'profile-name'
        name.textContent = profile.name || '未设置名称'

        const login = document.createElement('div')
        login.className = 'profile-login'
        login.textContent = '@' + profile.login + ' · ID: ' + profile.id

        info.append(name, login)

        const actions = document.createElement('div')
        actions.className = 'profile-actions'

        const editButton = document.createElement('button')
        editButton.type = 'button'
        editButton.textContent = '编辑名称'
        editButton.addEventListener('click', () => updateProfileName(profile))

        const deleteButton = document.createElement('button')
        deleteButton.type = 'button'
        deleteButton.textContent = '删除'
        deleteButton.addEventListener('click', () => deleteProfile(profile))

        actions.append(editButton, deleteButton)
        item.append(avatar, info, actions)

        return item
      }

      async function loadProfiles() {
        profileList.innerHTML = '<div class="empty">加载中...</div>'

        try {
          const response = await fetch('/profiles')
          const profiles = await response.json()

          if (!response.ok) {
            profileList.innerHTML = '<div class="empty">加载失败</div>'
            showMessage(JSON.stringify(profiles, null, 2), true)
            return
          }

          profileList.textContent = ''

          if (profiles.length === 0) {
            const empty = document.createElement('div')
            empty.className = 'empty'
            empty.textContent = '数据库里还没有用户，请先通过 Token 获取并保存。'
            profileList.append(empty)
            return
          }

          profiles.forEach((profile) => {
            profileList.append(createProfileItem(profile))
          })
        } catch (error) {
          profileList.innerHTML = '<div class="empty">加载失败，请检查服务是否正常运行</div>'
        }
      }

      async function updateProfileName(profile) {
        const nextName = window.prompt('请输入新的名称', profile.name || '')

        if (nextName === null) {
          return
        }

        try {
          const response = await fetch('/profiles/' + profile.id, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ name: nextName.trim() || null }),
          })

          const data = await response.json()

          if (!response.ok) {
            showMessage(JSON.stringify(data, null, 2), true)
            return
          }

          showMessage(JSON.stringify(data, null, 2))
          await loadProfiles()
        } catch (error) {
          showMessage('更新失败，请检查服务是否正常运行', true)
        }
      }

      async function deleteProfile(profile) {
        const confirmed = window.confirm('确认删除 @' + profile.login + ' 吗？')

        if (!confirmed) {
          return
        }

        try {
          const response = await fetch('/profiles/' + profile.id, {
            method: 'DELETE',
          })

          const data = await response.json()

          if (!response.ok) {
            showMessage(JSON.stringify(data, null, 2), true)
            return
          }

          showMessage(JSON.stringify(data, null, 2))
          await loadProfiles()
        } catch (error) {
          showMessage('删除失败，请检查服务是否正常运行', true)
        }
      }

      form.addEventListener('submit', async (event) => {
        event.preventDefault()

        showMessage('请求中...')

        const token = tokenInput.value.trim()

        if (!token) {
          showMessage('请先输入 GitHub Token', true)
          return
        }

        try {
          const response = await fetch('/github/profile', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ token }),
          })

          const data = await response.json()

          if (!response.ok) {
            showMessage(JSON.stringify(data, null, 2), true)
            return
          }

          showMessage(JSON.stringify(data, null, 2))
          tokenInput.value = ''
          await loadProfiles()
        } catch (error) {
          showMessage('请求失败，请检查服务是否正常运行', true)
        }
      })

      refreshButton.addEventListener('click', loadProfiles)
      loadProfiles()
    </script>
  </body>
</html>
  `)
})

app.get('/github/ping', async (c) => {
  const response = await fetch('https://api.github.com')
  return c.json({
    ok: response.ok,
    status: response.status,
  })
})

app.post("/github/profile", async (c) => {
   const body = await c.req.json<{ token?: string }>()

  if (!body.token) {
    return c.json({ error: 'token is required' }, 400)
  }

  const response = await fetch('https://api.github.com/user', {
    headers: {
      Authorization: `Bearer ${body.token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'hono-sam-aws-learning',
    },
  })

  if (!response.ok) {
    return c.json(
      {
        error: 'failed to fetch GitHub profile',
        status: response.status,
      },
      400
    )
  }

  // GitHub 返回的数据大概长这样
  const profile = await response.json() as {
    id: number
    login: string
    name: string | null
    avatar_url: string | null
    html_url: string | null
  }

  try {
    // Token 不会发送给 Go；Go 只接收 GitHub 返回的公开用户资料。
    const savedProfile = await upsertGitHubProfile({
      githubId: profile.id,
      login: profile.login,
      name: profile.name,
      avatarUrl: profile.avatar_url,
      htmlUrl: profile.html_url,
    })
    c.header('X-Profile-Event-Queued', String(await queueProfileSavedEvent(savedProfile)))
    return c.json(savedProfile, 201)
  } catch (error) {
    return goDataErrorResponse(error)
  }
})

app.get('/profiles', async (c) => {
  try {
    return c.json(await listProfiles())
  } catch (error) {
    return goDataErrorResponse(error)
  }
})

app.get('/profiles/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (Number.isNaN(id)) {
    return c.json({ error: 'id must be a number' }, 400)
  }

  try {
    return c.json(await getProfile(id))
  } catch (error) {
    return goDataErrorResponse(error)
  }
})

app.post('/profiles', async (c) => {
  const body = await c.req.json<{
    githubId?: number
    login?: string
    name?: string
    avatarUrl?: string
    htmlUrl?: string
  }>()

  if (!body.githubId || !body.login) {
    return c.json({ error: 'githubId and login are required' }, 400)
  }
  try {
    const profile = await createProfile({
      githubId: body.githubId,
      login: body.login,
      name: body.name,
      avatarUrl: body.avatarUrl,
      htmlUrl: body.htmlUrl,
    })
    c.header('X-Profile-Event-Queued', String(await queueProfileSavedEvent(profile)))
    return c.json(profile, 201)
  } catch (error) {
    return goDataErrorResponse(error)
  }
})

app.patch('/profiles/:id', async (c) => {
  const id = Number(c.req.param('id'))

  if (Number.isNaN(id)) {
    return c.json({ error: 'id must be a number' }, 400)
  }

  const body = await c.req.json<{
    login?: string
    name?: string
    avatarUrl?: string
    htmlUrl?: string
  }>()
  try {
    const profile = await updateProfile(id, body)
    c.header('X-Profile-Event-Queued', String(await queueProfileSavedEvent(profile)))
    return c.json(profile)
  } catch (error) {
    return goDataErrorResponse(error)
  }
})

app.post('/profiles/:id/introduction', async (c) => {
  const id = Number(c.req.param('id'))
  if (Number.isNaN(id)) {
    return c.json({ error: 'id must be a number' }, 400)
  }

  try {
    return c.json(await generateIntroduction(id))
  } catch (error) {
    return goDataErrorResponse(error)
  }
})

app.delete('/profiles/:id', async (c) => {
  const id = Number(c.req.param('id'))

  if (Number.isNaN(id)) {
    return c.json({ error: 'id must be a number' }, 400)
  }
  try {
    return c.json(await deleteProfile(id))
  } catch (error) {
    return goDataErrorResponse(error)
  }
})

export default app
