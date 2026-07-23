import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  CheckCircle2,
  ExternalLink,
  Code2,
  LoaderCircle,
  LogIn,
  LogOut,
  Pencil,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserRound,
  UserSearch,
  X,
} from 'lucide-react'
import {
  ApiRequestError,
  checkHealth,
  deleteProfile,
  getSession,
  login,
  listProfiles,
  logout,
  saveGithubProfile,
  updateProfileName,
} from './api'
import type { Profile } from './types'
import IntroductionPage from './IntroductionPage'
import './App.css'

type Notice = {
  tone: 'success' | 'error'
  text: string
}

function getErrorMessage(error: unknown) {
  if (error instanceof ApiRequestError) {
    return error.message
  }

  return '请求失败，请确认后端服务已经启动。'
}

type AuthenticatedPageProps = {
  username: string
  onLogout: () => Promise<void>
}

function ProfilesPage({ username, onLogout }: AuthenticatedPageProps) {
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [token, setToken] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [apiOnline, setApiOnline] = useState<boolean | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editingName, setEditingName] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)

  const loadProfiles = useCallback(async (manual = false) => {
    if (manual) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }

    try {
      const nextProfiles = await listProfiles()
      setProfiles(nextProfiles)
      setApiOnline(true)
    } catch (error) {
      setApiOnline(false)
      setNotice({ tone: 'error', text: getErrorMessage(error) })
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void Promise.all([
      checkHealth().then(setApiOnline).catch(() => setApiOnline(false)),
      loadProfiles(),
    ])
  }, [loadProfiles])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const normalizedToken = token.trim()
    if (!normalizedToken) {
      setNotice({ tone: 'error', text: '请输入 GitHub Personal Access Token。' })
      return
    }

    setSaving(true)
    setNotice(null)

    try {
      const profile = await saveGithubProfile(normalizedToken)
      setToken('')
      setNotice({
        tone: 'success',
        text: `已保存 @${profile.login} 的 GitHub 资料。`,
      })
      await loadProfiles()
    } catch (error) {
      setNotice({ tone: 'error', text: getErrorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  function beginEditing(profile: Profile) {
    setEditingId(profile.id)
    setEditingName(profile.name ?? '')
    setNotice(null)
  }

  function cancelEditing() {
    setEditingId(null)
    setEditingName('')
  }

  async function handleUpdate(profile: Profile) {
    setBusyId(profile.id)

    try {
      const updated = await updateProfileName(
        profile.id,
        editingName.trim() || null,
      )
      setProfiles((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      )
      cancelEditing()
      setNotice({ tone: 'success', text: `已更新 @${profile.login} 的名称。` })
    } catch (error) {
      setNotice({ tone: 'error', text: getErrorMessage(error) })
    } finally {
      setBusyId(null)
    }
  }

  async function handleDelete(profile: Profile) {
    if (!window.confirm(`确认删除 @${profile.login} 吗？`)) {
      return
    }

    setBusyId(profile.id)

    try {
      await deleteProfile(profile.id)
      setProfiles((current) => current.filter((item) => item.id !== profile.id))
      setNotice({ tone: 'success', text: `已删除 @${profile.login}。` })
    } catch (error) {
      setNotice({ tone: 'error', text: getErrorMessage(error) })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="GitHub Profile 首页">
          <span className="brand-mark"><Code2 size={20} /></span>
          <span>GitHub Profile</span>
        </a>
        <div className="topbar-actions">
          <div
            className={`api-status ${apiOnline === false ? 'offline' : ''}`}
            aria-live="polite"
          >
            <span className="status-dot" />
            {apiOnline === null ? '检测接口' : apiOnline ? 'API 正常' : 'API 离线'}
          </div>
          <span className="signed-in-user">{username}</span>
          <button className="logout-button" type="button" onClick={() => void onLogout()}>
            <LogOut size={16} /> 退出
          </button>
        </div>
      </header>

      <main>
        <section className="page-heading">
          <div>
            <p className="eyebrow">PROFILE WORKSPACE</p>
            <h1>GitHub 用户资料</h1>
            <p className="heading-copy">获取 GitHub 账户信息，并维护数据库中的用户记录。</p>
          </div>
          <div className="summary" aria-label="用户数量">
            <UserRound size={18} />
            <span><strong>{profiles.length}</strong> 位用户</span>
          </div>
        </section>

        <section className="import-section" aria-labelledby="import-title">
          <div className="section-title">
            <div>
              <h2 id="import-title">导入 GitHub 用户</h2>
              <p>Token 仅用于本次请求，不会在浏览器或数据库中保存。</p>
            </div>
            <ShieldCheck size={22} aria-hidden="true" />
          </div>

          <form className="token-form" onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="github-token">Personal Access Token</label>
              <input
                id="github-token"
                type="password"
                value={token}
                onChange={(event) => setToken(event.target.value)}
                placeholder="github_pat_..."
                autoComplete="off"
                spellCheck="false"
              />
            </div>
            <button className="primary-button" type="submit" disabled={saving}>
              {saving ? <LoaderCircle className="spin" size={18} /> : <UserSearch size={18} />}
              {saving ? '正在保存' : '获取并保存'}
            </button>
          </form>
        </section>

        {notice && (
          <div className={`notice ${notice.tone}`} role="status">
            {notice.tone === 'success' ? <CheckCircle2 size={18} /> : <X size={18} />}
            <span>{notice.text}</span>
            <button type="button" onClick={() => setNotice(null)} aria-label="关闭消息" title="关闭">
              <X size={16} />
            </button>
          </div>
        )}

        <section className="profiles-section" aria-labelledby="profiles-title">
          <div className="profiles-toolbar">
            <div>
              <h2 id="profiles-title">数据库用户</h2>
              <p>当前 PostgreSQL 中保存的 GitHub 资料。</p>
            </div>
            <button
              className="icon-button"
              type="button"
              onClick={() => void loadProfiles(true)}
              disabled={refreshing}
              aria-label="刷新用户列表"
              title="刷新用户列表"
            >
              <RefreshCw className={refreshing ? 'spin' : ''} size={18} />
            </button>
          </div>

          {loading ? (
            <div className="state-panel"><LoaderCircle className="spin" size={22} /> 正在加载用户...</div>
          ) : profiles.length === 0 ? (
            <div className="state-panel empty-state">
              <UserRound size={28} />
              <div><strong>暂无用户</strong><span>通过上方 Token 导入第一位 GitHub 用户。</span></div>
            </div>
          ) : (
            <div className="profile-list">
              {profiles.map((profile) => {
                const isEditing = editingId === profile.id
                const isBusy = busyId === profile.id

                return (
                  <article className="profile-row" key={profile.id}>
                    <div className="avatar-wrap">
                      {profile.avatarUrl ? (
                        <img src={profile.avatarUrl} alt={`${profile.login} 的头像`} />
                      ) : (
                        <UserRound size={24} />
                      )}
                    </div>

                    <div className="profile-main">
                      {isEditing ? (
                        <div className="edit-field">
                          <label htmlFor={`name-${profile.id}`}>用户名称</label>
                          <input
                            id={`name-${profile.id}`}
                            value={editingName}
                            onChange={(event) => setEditingName(event.target.value)}
                            autoFocus
                          />
                        </div>
                      ) : (
                        <>
                          <div className="profile-title-line">
                            <h3>{profile.name || '未设置名称'}</h3>
                            {profile.htmlUrl && (
                              <a href={profile.htmlUrl} target="_blank" rel="noreferrer" aria-label={`打开 ${profile.login} 的 GitHub`} title="打开 GitHub">
                                <ExternalLink size={15} />
                              </a>
                            )}
                          </div>
                          <p>@{profile.login}</p>
                        </>
                      )}
                    </div>

                    <div className="profile-meta">
                      <span>GitHub ID</span>
                      <strong>{profile.githubId}</strong>
                    </div>

                    <div className="profile-actions">
                      {isEditing ? (
                        <>
                          <button className="icon-button success-button" type="button" onClick={() => void handleUpdate(profile)} disabled={isBusy} aria-label="保存名称" title="保存名称">
                            {isBusy ? <LoaderCircle className="spin" size={17} /> : <Save size={17} />}
                          </button>
                          <button className="icon-button" type="button" onClick={cancelEditing} disabled={isBusy} aria-label="取消编辑" title="取消编辑"><X size={17} /></button>
                        </>
                      ) : (
                        <>
                          <a className="icon-button introduction-button" href={`/profiles/${profile.id}/introduction`} aria-label="打开个人介绍" title="个人介绍">
                            <Sparkles size={17} />
                          </a>
                          <button className="icon-button" type="button" onClick={() => beginEditing(profile)} disabled={isBusy} aria-label="编辑名称" title="编辑名称"><Pencil size={17} /></button>
                          <button className="icon-button danger-button" type="button" onClick={() => void handleDelete(profile)} disabled={isBusy} aria-label="删除用户" title="删除用户">
                            {isBusy ? <LoaderCircle className="spin" size={17} /> : <Trash2 size={17} />}
                          </button>
                        </>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      </main>

      <footer>Hono / Go API · PostgreSQL · AWS Learning Project</footer>
    </div>
  )
}

type LoginPageProps = {
  onAuthenticated: (username: string) => void
}

function LoginPage({ onAuthenticated }: LoginPageProps) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      const session = await login(username.trim(), password)
      if (session.authenticated && session.username) {
        onAuthenticated(session.username)
      } else {
        setError('登录失败，请重试。')
      }
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-card" aria-labelledby="login-title">
        <div className="login-mark"><Code2 size={28} /></div>
        <p className="eyebrow">ADMIN CONSOLE</p>
        <h1 id="login-title">管理员登录</h1>
        <p className="login-copy">登录后才能管理 GitHub 用户资料与个人介绍。</p>

        <form className="login-form" onSubmit={handleLogin}>
          <div className="field">
            <label htmlFor="admin-username">用户名</label>
            <input id="admin-username" value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" required />
          </div>
          <div className="field">
            <label htmlFor="admin-password">密码</label>
            <input id="admin-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required />
          </div>
          {error && <div className="login-error" role="alert">{error}</div>}
          <button className="primary-button login-submit" type="submit" disabled={submitting}>
            {submitting ? <LoaderCircle className="spin" size={18} /> : <LogIn size={18} />}
            {submitting ? '正在登录' : '登录'}
          </button>
        </form>
        {import.meta.env.DEV && <p className="local-login-hint">本地学习账号：admin / 123456</p>}
      </section>
    </main>
  )
}

function App() {
  const [sessionLoading, setSessionLoading] = useState(true)
  const [authenticatedUsername, setAuthenticatedUsername] = useState<string | null>(null)

  useEffect(() => {
    getSession()
      .then((session) => setAuthenticatedUsername(session.authenticated ? session.username : null))
      .catch(() => setAuthenticatedUsername(null))
      .finally(() => setSessionLoading(false))
  }, [])

  async function handleLogout() {
    try {
      await logout()
    } finally {
      setAuthenticatedUsername(null)
    }
  }

  if (sessionLoading) {
    return <div className="auth-loading"><LoaderCircle className="spin" size={24} /> 正在检查登录状态...</div>
  }

  if (!authenticatedUsername) {
    return <LoginPage onAuthenticated={setAuthenticatedUsername} />
  }

  const introductionMatch = window.location.pathname.match(/^\/profiles\/(\d+)\/introduction\/?$/)

  if (introductionMatch) {
    return <IntroductionPage profileId={Number(introductionMatch[1])} />
  }

  return <ProfilesPage username={authenticatedUsername} onLogout={handleLogout} />
}

export default App
