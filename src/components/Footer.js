import React from 'react'

import gatsby from '../assets/gatsby.png'
import github from '../assets/nav-github.png'
import { Mail } from '../assets/Mail'
import { Rss } from '../assets/Rss'
import { Heart } from '../assets/Heart'
import { SocialIcon } from 'react-social-icons'
import { LinkedIn } from '../assets/LinkedIn'
import { Discord } from '../assets/Discord'
import { LinkedIn } from '../assets/LinkedIn'

const links = [
  { url: 'mailto:mherub.diu.cse@gmail.com', label: 'Email', Icon: Mail },
  { url: '/rss.xml', label: 'RSS feed', Icon: Rss },
  { url: 'https://www.linkedin.com/in/mherub-ahsan-27967b117', label: 'LinkedIn', Icon: LinkedIn },
  { url: 'https://discord.com/users/mherub_004', label: 'Discord', Icon: Discord },
]
const madeWithLinks = [
  { url: 'https://www.gatsbyjs.org', label: 'Gatsby', icon: gatsby },
  { url: 'https://github.com/mherub004', label: 'GitHub', icon: github },
]

export const Footer = () => {
  return (
    <footer className="footer">
      <section className="footer-section">
        <nav className="footer-menu">
          {links.map((link) => (
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              key={link.url}
              className="footer-link"
            >
              {link.Icon ? (
                <link.Icon size={15} />
              ) : (
                <SocialIcon url={link.url} style={{ height: 15, width: 15 }} />
              )}
              {link.label}
            </a>
          ))}
        </nav>
        <nav className="footer-menu-buttons">
          {madeWithLinks.map((link) => (
            <a
              href={link.url}
              title={link.label}
              target="_blank"
              rel="noopener noreferrer"
              key={link.url}
              className="button small"
            >
              <img src={link.icon} alt="" />
              <span>{link.label}</span>
            </a>
          ))}
        </nav>
        <div className="footer-made-by">
          Made with <Heart size={14} /> by Mherub Ahsan
        </div>
      </section>
    </footer>
  )
}
