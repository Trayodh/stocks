import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { isConfigured } from '../lib/supabase'

export default function Auth() {
  const [tab, setTab]           = useState('login')   // 'login' | 'signup'
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [name, setName]         = useState('')
  const [showPw, setShowPw]     = useState(false)
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState('')
  const [success, setSuccess]   = useState('')

  const { signInEmail, signUpEmail } = useAuth()
  const navigate = useNavigate()
  const configured = isConfigured()

  async function handleSubmit(e) {
    e.preventDefault()
    setError(''); setSuccess(''); setLoading(true)
    try {
      if (tab === 'login') {
        const err = await signInEmail(email, password)
        if (err) setError(err.message)
        else navigate('/', { replace: true })
      } else {
        if (!name.trim()) { setError('Please enter your name'); setLoading(false); return }
        const err = await signUpEmail(email, password, name.trim())
        if (err) setError(err.message)
        else setSuccess('Account created! Check your email for a confirmation link, then log in.')
      }
    } finally {
      setLoading(false)
    }
  }


  return (
    <div className="auth-page">
      {/* Background glow orbs */}
      <div className="auth-orb auth-orb-1" />
      <div className="auth-orb auth-orb-2" />

      <div className="auth-card">
        {/* Brand */}
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div style={{ fontSize: '2.2rem', marginBottom: 8 }}>📈</div>
          <div style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 800, fontSize: '1.5rem', letterSpacing: '-0.02em' }}>
            NSM Pro
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 4 }}>
            Indian Stock Market Intelligence
          </div>
        </div>

        {/* Supabase not configured warning */}
        {!configured && (
          <div style={{
            padding: '10px 14px', marginBottom: 20, borderRadius: 'var(--r-sm)',
            background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)',
            fontSize: '0.78rem', color: 'var(--amber)', lineHeight: 1.5,
          }}>
            ⚠️ Supabase not configured yet. Fill in <code>.env.local</code> with your project URL and anon key, then restart the dev server.
          </div>
        )}

        {/* Tab switcher */}
        <div className="auth-tabs">
          <button
            className={`auth-tab${tab === 'login' ? ' active' : ''}`}
            onClick={() => { setTab('login'); setError(''); setSuccess('') }}
            id="tab-login"
          >
            Sign In
          </button>
          <button
            className={`auth-tab${tab === 'signup' ? ' active' : ''}`}
            onClick={() => { setTab('signup'); setError(''); setSuccess('') }}
            id="tab-signup"
          >
            Create Account
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {tab === 'signup' && (
            <div className="auth-field">
              <label className="auth-label">Full Name</label>
              <input
                id="auth-name"
                className="auth-input"
                type="text"
                placeholder="Rahul Sharma"
                value={name}
                onChange={e => setName(e.target.value)}
                autoComplete="name"
                required={tab === 'signup'}
              />
            </div>
          )}

          <div className="auth-field">
            <label className="auth-label">Email</label>
            <input
              id="auth-email"
              className="auth-input"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </div>

          <div className="auth-field">
            <label className="auth-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Password</span>
              {tab === 'login' && (
                <span style={{ fontSize: '0.68rem', color: 'var(--accent)', cursor: 'pointer' }}>
                  Forgot password?
                </span>
              )}
            </label>
            <div style={{ position: 'relative' }}>
              <input
                id="auth-password"
                className="auth-input"
                type={showPw ? 'text' : 'password'}
                placeholder={tab === 'signup' ? 'Min 6 characters' : '••••••••••'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                minLength={6}
                required
                style={{ paddingRight: 40 }}
              />
              <button
                type="button"
                onClick={() => setShowPw(v => !v)}
                style={{
                  position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
                  background: 'none', border: 'none', cursor: 'pointer',
                  color: 'var(--text-muted)', fontSize: '0.9rem',
                }}
              >
                {showPw ? '🙈' : '👁'}
              </button>
            </div>
          </div>

          {/* Error / Success */}
          {error && (
            <div style={{
              padding: '10px 14px', borderRadius: 'var(--r-sm)',
              background: 'rgba(255,77,109,0.1)', border: '1px solid rgba(255,77,109,0.3)',
              color: 'var(--loss)', fontSize: '0.8rem',
            }}>
              ✕ {error}
            </div>
          )}
          {success && (
            <div style={{
              padding: '10px 14px', borderRadius: 'var(--r-sm)',
              background: 'rgba(0,212,160,0.1)', border: '1px solid rgba(0,212,160,0.3)',
              color: 'var(--gain)', fontSize: '0.8rem',
            }}>
              ✓ {success}
            </div>
          )}

          {/* Submit */}
          <button
            id="auth-submit"
            type="submit"
            disabled={loading || !configured}
            className="btn btn-primary"
            style={{ marginTop: 4, padding: '11px', fontSize: '0.9rem', fontWeight: 700 }}
          >
            {loading ? (
              <span style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'center' }}>
                <span className="spinner-sm" /> {tab === 'login' ? 'Signing in…' : 'Creating account…'}
              </span>
            ) : (
              tab === 'login' ? 'Sign In' : 'Create Account'
            )}
          </button>
        </form>

        {/* Footer note */}
        <div style={{ marginTop: 20, fontSize: '0.67rem', color: 'var(--text-muted)', textAlign: 'center', lineHeight: 1.6 }}>
          By signing in you agree to our Terms of Service.<br />
          Your data is stored securely in Supabase and never shared.
        </div>
      </div>
    </div>
  )
}
