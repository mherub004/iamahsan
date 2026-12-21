import React, { useState, useEffect } from 'react'
import Helmet from 'react-helmet'

import favicon from '../../static/logo.png'
import { Navigation } from './Navigation'
import { Footer } from './Footer'
import { Sidebar } from './Sidebar'
import { CookieConsent } from './CookieConsent'
import config from '../utils/config'

import '../styles/style.css'
import '../styles/new-moon.css'

export const Layout = ({ data, location, children }) => {
  const [theme, setTheme] = useState('dark')
  const [currentColor, setCurrentColor] = useState('var(--theme-pink)')
  const isNote =
    data?.markdownRemark?.frontmatter?.categories?.includes('Personal')

  const handleUpdateTheme = (newTheme) => {
    const html = document.documentElement
    window.localStorage.setItem('theme', newTheme)
    document.documentElement.style.setProperty('color-scheme', newTheme)

    if (newTheme === 'light') {
      html.classList.add('is-light')
      html.classList.remove('is-dark')
    }

    if (newTheme === 'dark') {
      html.classList.add('is-dark')
      html.classList.remove('is-light')
    }

    setTheme(newTheme)
    window.dispatchEvent(
      new CustomEvent('themechange', { detail: { theme: newTheme } })
    )
  }

  useEffect(() => {
    const html = document.documentElement
    const savedTheme = window.localStorage.getItem('theme')

    if (savedTheme) {
      setTheme(savedTheme)
      document.documentElement.style.setProperty('color-scheme', savedTheme)

      if (savedTheme === 'light') {
        html.classList.add('is-light')
        html.classList.remove('is-dark')
      }

      if (savedTheme === 'dark') {
        html.classList.add('is-dark')
        html.classList.remove('is-light')
      }
    }
  }, [])

  return (
    <div>
      <Helmet htmlAttributes={{ lang: 'en' }}>
          {/* Organization schema for Google */}
          <script type="application/ld+json">{`{
  "@context": "https://schema.org",
  "@type": "Organization",
  "url": "https://iamahsan.org",
  "logo": "https://iamahsan.org/static/logo.png"
}`}</script>
          {/* Open Graph / Twitter meta tags for rich previews */}
          <meta property="og:title" content="Mherub Ahsan's Website" />
          <meta property="og:description" content="IT systems, cloud engineering, and practical AI. Notes and projects from Mherub Ahsan." />
          <meta property="og:image" content="https://iamahsan.org/static/logo.png" />
          <meta property="og:url" content="https://iamahsan.org" />
          <meta name="twitter:card" content="summary_large_image" />
          <meta name="twitter:title" content="Mherub Ahsan's Website" />
          <meta name="twitter:description" content="IT systems, cloud engineering, and practical AI. Notes and projects from Mherub Ahsan." />
          <meta name="twitter:image" content="https://iamahsan.org/static/logo.png" />
          <link rel="apple-touch-icon" href="/favicon.ico" />
        <link rel="shortcut icon" type="image/png" href={favicon} />
                <link rel="icon" type="image/x-icon" href="/favicon.ico" />
        {location?.pathname && (
          <link
            rel="canonical"
            href={`${config.siteUrl}${location.pathname}`}
          />
        )}
      </Helmet>

      <div id="layout" className="layout">
        <Navigation
          handleUpdateTheme={handleUpdateTheme}
          theme={theme}
          currentColor={currentColor}
          setCurrentColor={setCurrentColor}
        />
        <Sidebar
          handleUpdateTheme={handleUpdateTheme}
          theme={theme}
          currentColor={currentColor}
          setCurrentColor={setCurrentColor}
        />
        <div className="main-wrapper">
          <div className={`main-container ${isNote ? 'is-note' : ''}`}>
            {children}
          </div>
          <Footer />
        </div>
      </div>

      <CookieConsent />
    </div>
  )
}
