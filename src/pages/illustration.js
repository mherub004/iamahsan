import React from 'react'
import Helmet from 'react-helmet'

import { Layout } from '../components/Layout'
import { SEO } from '../components/SEO'
import { Hero } from '../components/Hero'
import { PageLayout } from '../components/PageLayout'
import config from '../utils/config'

const images = [
  { url: '/illustrations/erlangen.png', title: 'Erlangen, Germany' },
  { url: '/illustrations/cloud.png', title: 'Cloud & Infrastructure' },
  { url: '/illustrations/data.png', title: 'Data & AI' },
]

export default function Illustration() {
  const title = 'Art'
  const description = 'A few visuals from my world — systems, data, and home.'

  return (
    <>
      <Helmet title={`${title} | ${config.siteTitle}`} />
      <SEO customTitle={title} customDescription={description} />

      <PageLayout>
        <Hero title={title} description={description} />

        <div className="cards">
          {images.map((image) => {
            return (
              <div className="card" key={image.url}>
                <a href={image.url} target="_blank" rel="noreferrer">
                  <div>{image.title}</div>

                  <div
                    className="image-thumbnail"
                    style={{ backgroundImage: `url('${image.url}')` }}
                    alt={image.title}
                  />
                </a>
              </div>
            )
          })}
        </div>
      </PageLayout>
    </>
  )
}

Illustration.Layout = Layout
