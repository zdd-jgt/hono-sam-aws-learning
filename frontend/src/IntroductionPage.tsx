import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  Code2,
  ExternalLink,
  LoaderCircle,
  Sparkles,
  UserRound,
} from 'lucide-react'
import {
  ApiRequestError,
  generateProfileIntroduction,
  getProfile,
} from './api'
import type { Profile } from './types'

type IntroductionPageProps = {
  profileId: number
}

function getErrorMessage(error: unknown) {
  if (error instanceof ApiRequestError) {
    return error.message
  }
  return '请求失败，请确认 Go 后端已经启动。'
}

export default function IntroductionPage({ profileId }: IntroductionPageProps) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    getProfile(profileId)
      .then(setProfile)
      .catch((requestError) => setError(getErrorMessage(requestError)))
      .finally(() => setLoading(false))
  }, [profileId])

  async function handleGenerate() {
    setGenerating(true)
    setError(null)

    try {
      setProfile(await generateProfileIntroduction(profileId))
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setGenerating(false)
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="GitHub Profile 首页">
          <span className="brand-mark"><Code2 size={20} /></span>
          <span>GitHub Profile</span>
        </a>
        <span className="page-badge"><Sparkles size={14} /> 个人介绍页</span>
      </header>

      <main className="introduction-page">
        <a className="back-link" href="/">
          <ArrowLeft size={16} /> 返回用户列表
        </a>

        {loading ? (
          <div className="introduction-state">
            <LoaderCircle className="spin" size={24} /> 正在加载用户资料...
          </div>
        ) : error && !profile ? (
          <div className="introduction-state error-state">{error}</div>
        ) : profile ? (
          <>
            <section className="introduction-hero">
              <div className="introduction-avatar">
                {profile.avatarUrl ? (
                  <img src={profile.avatarUrl} alt={`${profile.login} 的头像`} />
                ) : (
                  <UserRound size={42} />
                )}
              </div>
              <div className="introduction-identity">
                <p className="eyebrow">PERSONAL INTRODUCTION</p>
                <h1>{profile.name || profile.login}</h1>
                <p>@{profile.login}</p>
              </div>
              {profile.htmlUrl && (
                <a className="github-link" href={profile.htmlUrl} target="_blank" rel="noreferrer">
                  查看 GitHub <ExternalLink size={15} />
                </a>
              )}
            </section>

            {error && <div className="notice error" role="alert"><span>{error}</span></div>}

            <section className="introduction-card" aria-labelledby="introduction-title">
              <div className="introduction-card-heading">
                <div>
                  <p className="eyebrow">ABOUT ME</p>
                  <h2 id="introduction-title">个人介绍</h2>
                </div>
                <Sparkles size={21} aria-hidden="true" />
              </div>

              {profile.introduction ? (
                <p className="introduction-copy">{profile.introduction}</p>
              ) : (
                <div className="introduction-empty">
                  暂无个人介绍，点击下方按钮根据用户名生成。
                </div>
              )}

              <div className="introduction-actions">
                <p>使用 Go 本地固定模板生成，不调用外部 AI 服务。</p>
                <button className="primary-button" type="button" onClick={() => void handleGenerate()} disabled={generating}>
                  {generating ? <LoaderCircle className="spin" size={18} /> : <Sparkles size={18} />}
                  {generating ? '正在生成' : profile.introduction ? '重新生成' : '生成个人介绍'}
                </button>
              </div>
            </section>
          </>
        ) : null}
      </main>

      <footer>Go API · Local Template · PostgreSQL</footer>
    </div>
  )
}
