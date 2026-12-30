import React from 'react'
import { Link } from 'gatsby'

export const AuthorCard = () => {
  return (
    <aside className="author-card">
      <img src="/logo.png" alt="Mherub Ahsan" width="80" height="80" />
      <p>
        Hey! I'm Mherub, an IT System Administrator and M.Sc. Data Science
        student tending to this digital garden. You can read{' '}
        <Link to="/me">more about me</Link>, or get in touch by{' '}
        <a
          href="mailto:mherub.diu.cse@gmail.com"
          target="_blank"
          rel="noopener noreferrer"
        >
          email
        </a>
        .
      </p>
    </aside>
  )
}
