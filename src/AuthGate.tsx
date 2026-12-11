'use client'

import { FormEvent, useEffect, useState } from 'react'
import type { CurrentUser } from './server/auth'

export default function AuthGate({ children }: { children: (user: CurrentUser) => React.ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(false)

  useEffect(() => { fetch('/api/auth/me').then(response => response.ok ? response.json() : null).then(payload => setUser(payload?.user ?? null)).catch(() => setUser(null)).finally(() => setLoading(false)) }, [])
  if (loading) return <div className="auth-loading">Loading LeadAxis…</div>
  if (user) return <>{children(user)}</>

  async function submit(event: FormEvent) {
    event.preventDefault(); setError('')
    const response = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password, remember: rememberMe }) })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) { setError(payload.error ?? 'Unable to sign in'); return }
    setUser(payload.user)
  }

  return <main className="login-shell"><form className="login-card" onSubmit={submit}>
    <div className="brand login-brand"><div className="brand-mark"><span /></div><span className="brand-name">Lead<span>Axis</span></span></div>
    <div className="eyebrow">Secure workspace</div><h1>Welcome back</h1><p>Sign in to manage your leads and follow-ups.</p>
    <label>Username<input autoComplete="username" value={username} onChange={event => setUsername(event.target.value)} required /></label>
    <label>Password<div className="password-field"><input type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} required /><button type="button" onClick={() => setShowPassword(!showPassword)}>{showPassword ? 'Hide' : 'Show'}</button></div></label><label className="remember-row"><input type="checkbox" checked={rememberMe} onChange={event => setRememberMe(event.target.checked)} />Remember me for 30 days</label>
    {error && <div className="form-error" role="alert">{error}</div>}<button className="button primary login-submit" type="submit">Sign in</button>
  </form></main>
}
