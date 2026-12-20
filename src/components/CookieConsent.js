import React, { useEffect, useState } from 'react'

const STORAGE_KEY = 'cookie_consent_v1'

/**
 * CookieConsent — a small, polite GDPR-style banner.
 *
 * Shows once on first visit (or until a choice is saved). The choice is kept
 * in localStorage so returning visitors don't see it again.
 */
export const CookieConsent = () => {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    let saved = null
    try {
      saved = window.localStorage.getItem(STORAGE_KEY)
    } catch (e) {
      /* localStorage unavailable — still show the banner once per session */
    }
    if (!saved) {
      // Small delay so it appears after the page settles.
      const t = setTimeout(() => setVisible(true), 1200)
      return () => clearTimeout(t)
    }
    return undefined
  }, [])

  const choose = (choice) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, choice)
    } catch (e) {
      /* ignore */
    }
    setVisible(false)
  }

  if (!visible) return null

  return (
    <div className="cc-banner" role="dialog" aria-label="Cookie consent">
      <div className="cc-content">
        <p className="cc-text">
          <strong>Cookies &amp; privacy.</strong> This site uses cookies to keep
          things secure and make your visit run smoothly. No personal data is
          sold or shared. You can accept or decline at any time.
        </p>
        <div className="cc-actions">
          <button type="button" className="cc-btn cc-btn-primary" onClick={() => choose('accepted')}>
            Accept
          </button>
          <button type="button" className="cc-btn" onClick={() => choose('declined')}>
            Decline
          </button>
        </div>
      </div>
    </div>
  )
}
