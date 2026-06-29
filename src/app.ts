import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { getDb } from "./db/client";
import { githubProfiles } from "./db/schema";

// app.ts 只负责“这个应用有哪些接口”。
// 它不关心自己运行在本地，还是运行在 AWS Lambda。
const app = new Hono()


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

    <script>
      const form = document.getElementById('profile-form')
      const tokenInput = document.getElementById('token')
      const result = document.getElementById('result')

      form.addEventListener('submit', async (event) => {
        event.preventDefault()

        result.textContent = '请求中...'
        result.className = ''

        const token = tokenInput.value.trim()

        if (!token) {
          result.textContent = '请先输入 GitHub Token'
          result.className = 'error'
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
            result.textContent = JSON.stringify(data, null, 2)
            result.className = 'error'
            return
          }

          result.textContent = JSON.stringify(data, null, 2)
          tokenInput.value = ''
        } catch (error) {
          result.textContent = '请求失败，请检查服务是否正常运行'
          result.className = 'error'
        }
      })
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

  const db = await getDb()
  // db.insert(githubProfiles) 准备往 github_profiles 表插入数据。
  const [savedProfile] = await db
    .insert(githubProfiles)
    .values({
      githubId: profile.id,
      login: profile.login,
      name: profile.name,
      avatarUrl: profile.avatar_url,
      htmlUrl: profile.html_url,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: githubProfiles.githubId,
      set: {
        login: profile.login,
        name: profile.name,
        avatarUrl: profile.avatar_url,
        htmlUrl: profile.html_url,
        updatedAt: new Date(),
      },
    })
    .returning()

  return c.json(savedProfile, 201)
})

app.get('/profiles', async (c) => {
  const db = await getDb()
  const profiles = await db.select().from(githubProfiles)

  return c.json(profiles)
})

app.get('/profiles/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (Number.isNaN(id)) {
    return c.json({ error: 'id must be a number' }, 400)
  }

  const db = await getDb()
  const [profile] = await db
    .select()
    .from(githubProfiles)
    .where(eq(githubProfiles.id, id))

  if (!profile) {
    return c.json({ error: 'profile not found' }, 404)
  }

  return c.json(profile)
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
  const db = await getDb()
  const [profile] = await db
    .insert(githubProfiles)
    .values({
      githubId: body.githubId,
      login: body.login,
      name: body.name,
      avatarUrl: body.avatarUrl,
      htmlUrl: body.htmlUrl,
    })
    .returning()

  return c.json(profile, 201)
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
  const db = await getDb()
  const [profile] = await db
    .update(githubProfiles)
    .set({
      ...body,
      updatedAt: new Date(),
    })
    .where(eq(githubProfiles.id, id))
    .returning()

  if (!profile) {
    return c.json({ error: 'profile not found' }, 404)
  }

  return c.json(profile)
})

app.delete('/profiles/:id', async (c) => {
  const id = Number(c.req.param('id'))

  if (Number.isNaN(id)) {
    return c.json({ error: 'id must be a number' }, 400)
  }
  const db = await getDb()
  const [profile] = await db
    .delete(githubProfiles)
    .where(eq(githubProfiles.id, id))
    .returning()

  if (!profile) {
    return c.json({ error: 'profile not found' }, 404)
  }

  return c.json({ deleted: true, profile })
})

export default app