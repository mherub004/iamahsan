import React from 'react'
import { Link } from 'gatsby'

import { ColorDropdown } from './ColorDropdown'
import floppyLogo from '../assets/nav-floppy.png'
import { useSidebarImages } from '../utils/hooks/useSidebarImages'
import { mainNavLinks, subNavLinks } from '../data/navLinks'
import { Moon } from '../assets/Moon'
import { Sun } from '../assets/Sun'
import { Mail } from '../assets/Mail'
import { SocialIcon } from 'react-social-icons'
import { Rss } from '../assets/Rss'
import { GitHub } from '../assets/GitHub'
import { LinkedIn } from '../assets/LinkedIn'
import { Discord } from '../assets/Discord'

export const Sidebar = ({
  theme,
  handleUpdateTheme,
  currentColor,
  setCurrentColor,
}) => {
  const { newMoon } = useSidebarImages()
  const links = mainNavLinks
  const subLinks = subNavLinks
  const socialLinks = [
    {
      url: 'mailto:mherub.diu.cse@gmail.com',
      label: 'Email',
      Icon: Mail,
    },
    { url: 'https://github.com/mherub004', label: 'GitHub', Icon: GitHub },
    {
      url: 'https://www.linkedin.com/in/mherub-ahsan-27967b117',
      label: 'LinkedIn', Icon: LinkedIn,
    },
    { url: 'https://discord.com/users/mherub_004', label: 'Discord', Icon: Discord },
    { url: '/rss.xml', label: 'RSS feed', Icon: Rss },
  ]

  return (
    <aside className="sidebar">
      <section className="sidebar-section">
        <div className="sidebar-title-link">
          <Link to="/" className="flex-align-center gap">
            <span>
              <img
                src={floppyLogo}
                className="navbar-logo"
                alt="iamahsan.org"
                title="💾"
                height="16"
                width="16"
              />
            </span>
            <span className="site-name">iamahsan.org</span>
          </Link>
          <div className="flex-align-center">
            <ColorDropdown
              currentColor={currentColor}
              setCurrentColor={setCurrentColor}
            />
            <div className="tooltip-container">
              <button
                className="navbar-button"
                onClick={() => {
                  const newTheme = theme === 'dark' ? 'light' : 'dark'

                  handleUpdateTheme(newTheme)
                }}
              >
                {theme === 'dark' ? <Sun /> : <Moon />}
              </button>
              <div className="tooltip">Theme</div>
            </div>
          </div>
        </div>
      </section>

      <section className="sidebar-section">
        <div className="sidebar-content">
          <p>
            I'm <Link to="/me">Mherub</Link>, an IT System Administrator and
            M.Sc. Data Science student. This is my digital garden. 🌱
          </p>
        </div>
      </section>

      <section className="sidebar-section">
        <nav className="sidebar-nav-links">
          {links.map((link) => (
            <Link key={link.url} to={link.url} activeClassName="active">
              <img src={link.image} alt="" />
              {link.label}
            </Link>
          ))}
        </nav>
      </section>

      <div className="sidebar-bottom">
        <section className="sidebar-section">
          <nav className="sidebar-links">
            {socialLinks.map(({ url, label, Icon, image }) => (
              <div className="tooltip-container tooltip-above" key={url}>
                {url.startsWith('http') ? (
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={label}
                  >
                    {Icon ? (
                      <Icon size={20} />
                    ) : (
                      <SocialIcon url={url} style={{ height: 20, width: 20 }} />
                    )}
                  </a>
                ) : (
                  <a href={url} aria-label={label}>
                    {Icon ? (
                      <Icon size={20} />
                    ) : (
                      <SocialIcon url={url} style={{ height: 20, width: 20 }} />
                    )}
                  </a>
                )}
                <div className="tooltip">{label}</div>
              </div>
            ))}
          </nav>
        </section>

        <nav className="sidebar-sub-links">
          {subLinks.map((link, index) => (
            <React.Fragment key={link.url}>
              {index > 0 && <div className="divider" />}
              {link.url.startsWith('http') ? (
                <a href={link.url} target="_blank" rel="noopener noreferrer">
                  {link.label}
                </a>
              ) : (
                <Link to={link.url} activeClassName="active">
                  {link.label}
                </Link>
              )}
            </React.Fragment>
          ))}
        </nav>
      </div>
    </aside>
  )
}
