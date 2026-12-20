import React, { useEffect, useRef, useState } from 'react'
import config from '../utils/config'

/**
 * VerificationGate — a full-screen "Verifying you are human…" overlay.
 *
 * On first visit (no cf_verified cookie) it covers the page with a
 * Cloudflare-style challenge. The visitor solves the Turnstile widget, the
 * token is verified server-side via /api/verify-turnstile, and on success the
 * worker sets a cookie and the overlay fades away to reveal the site.
 *
 * Returning visitors (cookie present) skip the gate entirely.
 */

function getCookie(name) {
  if (typeof document === 'undefined') return null
  const m = document.cookie
    .split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(name + '='))
  return m ? decodeURIComponent(m.split('=').slice(1).join('=')) : null
}

export const VerificationGate = ({ children }) => {
  const [state, setState] = useState('checking') // checking | verifying | done | error
  const [alreadyVerified, setAlreadyVerified] = useState(false)
  const widgetRef = useRef(null)
  const containerRef = useRef(null)
  const turnstileLoadedRef = useRef(false)

  // On mount, check for the verification cookie.
  useEffect(() => {
    if (getCookie(config.verificationCookie)) {
      setAlreadyVerified(true)
    } else {
      setState('checking')
    }
  }, [])

  // Load the Turnstile script and render the widget once the page is visible.
  useEffect(() => {
    if (alreadyVerified) return

    const loadScript = () =>
      new Promise((resolve) => {
        if (window.turnstile) return resolve()
        const s = document.createElement('script')
        s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
        s.async = true
        s.onload = resolve
        document.head.appendChild(s)
      })

    const render = async () => {
      if (turnstileLoadedRef.current) return
      turnstileLoadedRef.current = true
      await loadScript()
      if (!window.turnstile || !containerRef.current) return
      window.turnstile.render(containerRef.current, {
        sitekey: config.turnstileSiteKey,
        theme: 'dark',
        callback: onSuccess,
        'expired-callback': onExpired,
        'error-callback': onError,
      })
    }

    setState('verifying')
    render()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alreadyVerified])

  const onSuccess = async (token) => {
    try {
      const res = await fetch(config.turnstileEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      })
      const data = await res.json().catch(() => ({ ok: false }))
      if (data.ok) {
        setState('done')
        // Give the success animation a moment before revealing.
        setTimeout(() => setAlreadyVerified(true), 700)
      } else {
        setState('error')
        window.turnstile?.reset(widgetRef.current)
        setTimeout(() => setState('verifying'), 1500)
      }
    } catch (e) {
      setState('error')
      window.turnstile?.reset(widgetRef.current)
      setTimeout(() => setState('verifying'), 1500)
    }
  }

  const onExpired = () => {
    window.turnstile?.reset(widgetRef.current)
    setState('verifying')
  }

  const onError = () => {
    setState('error')
    window.turnstile?.reset(widgetRef.current)
    setTimeout(() => setState('verifying'), 2000)
  }

  if (alreadyVerified) {
    return <>{children}</>
  }

  const spinnerText =
    state === 'error'
      ? 'Verification failed. Please try again.'
      : state === 'done'
      ? 'Verified — welcome!'
      : 'Verifying you are human…'

  return (
    <div className="vg-overlay" role="presentation" aria-live="polite">
      <div className="vg-card">
        <div className="vg-logo" aria-hidden="true">
          <span className="vg-logo-mark">✦</span>
        </div>
        <h1 className="vg-title">
          {state === 'done' ? 'Access Granted' : 'Checking your browser'}
        </h1>
        <p className="vg-subtitle">{spinnerText}</p>

        <div className="vg-spinner-wrap" aria-hidden="true">
          <div className={`vg-spinner ${state === 'done' ? 'is-done' : ''}`}>
            {state === 'done' ? '✓' : ''}
          </div>
        </div>

        {!['done', 'error'].includes(state) && (
          <div ref={containerRef} className="vg-widget" />
        )}

        <p className="vg-note">
          This site is protected by Cloudflare&nbsp;Turnstile. Please complete
          the challenge to continue.
        </p>
        <p className="vg-foot">
          <span className="vg-cloud">☁</span> Cloudflare
        </p>
      </div>
    </div>
  )
}
