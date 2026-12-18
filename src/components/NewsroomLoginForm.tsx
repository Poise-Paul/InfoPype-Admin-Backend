'use client'

import React, { useState } from 'react'

type Props = { adminRoute: string; apiRoute: string; userSlug: string }

/** Only follow `?redirect=` to a path inside the admin, never to another site. */
function safeRedirect(adminRoute: string): string {
  const target = new URLSearchParams(window.location.search).get('redirect')
  if (target && target.startsWith(adminRoute) && !target.startsWith('//') && !target.includes('\\')) return target
  return adminRoute
}

/** Sign-in form from the Figma "Admin-Login" frame. Posts to Payload's own login endpoint. */
export function NewsroomLoginForm({ adminRoute, apiRoute, userSlug }: Props) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`${apiRoute}/${userSlug}/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      if (res.ok) {
        // Full navigation so the admin loads with the new session cookie.
        window.location.assign(safeRedirect(adminRoute))
        return
      }
      const body = (await res.json().catch(() => null)) as { errors?: { message?: string }[] } | null
      setError(body?.errors?.[0]?.message ?? 'Sign-in failed. Please try again.')
    } catch {
      setError('Could not reach the server. Check your connection and try again.')
    }
    setBusy(false)
  }

  return (
    <div className="ip-login__main">
      <img src="/brand/infopype-icon-circle.svg" alt="" width={84} height={84} className="ip-login__mark" />
      <h2 className="ip-login__title">Sign in to the newsroom</h2>
      <p className="ip-login__subtitle">Staff access only. Your role decides what you can see.</p>

      <form className="ip-login__form" onSubmit={onSubmit} noValidate>
        <div className="ip-field">
          <label htmlFor="ip-email" className="ip-field__label">Work email</label>
          <div className="ip-field__box">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <rect x="2" y="4" width="20" height="16" rx="2" />
              <path d="m22 7-10 6L2 7" />
            </svg>
            <input
              id="ip-email"
              type="email"
              autoComplete="email"
              required
              placeholder="you@infopype.ng"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        </div>

        <div className="ip-field">
          <div className="ip-field__row">
            <label htmlFor="ip-password" className="ip-field__label">Password</label>
            <a href={`${adminRoute}/forgot`} className="ip-field__link">Forgot password?</a>
          </div>
          <div className="ip-field__box">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <rect x="4" y="11" width="16" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
            <input
              id="ip-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              className="ip-field__toggle"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                <circle cx="12" cy="12" r="3" />
                {showPassword && <path d="M3 3l18 18" />}
              </svg>
            </button>
          </div>
        </div>

        {error && (
          <p className="ip-login__error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="ip-login__submit" disabled={busy || !email || !password}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  )
}

export default NewsroomLoginForm
