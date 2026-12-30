import React, { useMemo } from 'react'
import { Link, graphql } from 'gatsby'

import Helmet from 'react-helmet'

import { Layout } from '../components/Layout'
import { Posts } from '../components/Posts'
import { Post } from '../components/Post'
import { SEO } from '../components/SEO'
import { Heading } from '../components/Heading'
import { Hero } from '../components/Hero'
import { PageLayout } from '../components/PageLayout'
import { projectsList } from '../data/projectsList'
import { shelvesList } from '../data/shelvesList'
import { seriesList } from '../data/seriesList'
import { getSimplifiedPosts, slugify } from '../utils/helpers'
import { useContentImages } from '../utils/hooks/useContentImages'
import config from '../utils/config'
import github from '../assets/nav-github.png'

export default function Index({ data }) {
  const latestPosts = data.latestPosts.edges
  const postCount = data.postCount.totalCount
  const imagesByPath = useContentImages()
  const recent = useMemo(
    () => getSimplifiedPosts(latestPosts, { thumbnails: true }),
    [latestPosts]
  )

  return (
    <>
      <Helmet title={config.siteTitle} />
      <SEO />

      <PageLayout>
        <Hero type="index">
          <div className="hero-wrapper">
            <div>
              <h1 className="flex-align-center gap">Hey, I'm Mherub!</h1>
              <p className="hero-description hero-tagline">
                IT systems, cloud engineering, and practical AI.
              </p>
              <Heading title="A brief timeline" small />
              <ul className="hero-eras">
                <li>
                  <span className="era-dates">Earlier</span>
                  <span>
                    Curious about how computers, networks, and the internet
                    actually work — tinkering and self-teaching along the way.
                  </span>
                </li>
                <li>
                  <span className="era-dates">Now</span>
                  <span>
                    <Link to="/me">IT System Administrator</Link> at ABL GmbH,
                    keeping systems running for 150&ndash;500 users — Microsoft
                    365, identity, endpoints, networking, and the hardware
                    people rely on.
                  </span>
                </li>
                <li>
                  <span className="era-dates">Also</span>
                  <span>
                    <Link to="/me">M.Sc. Data Science student</Link> at FAU
                    Erlangen, connecting machine learning and AI with hands-on
                    IT operations.
                  </span>
                </li>
                <li>
                  <span className="era-dates">Exploring</span>
                  <span>
                    Cloud engineering with Azure, Docker, Terraform, and
                    Kubernetes — building the bridge between reliable
                    infrastructure and modern tooling.
                  </span>
                </li>
              </ul>
              <p className="hero-description">
                <Link to="/blog">{postCount} posts</Link>, notes, and projects
                as I keep learning and building.
              </p>
            </div>
            <div className="hero-image-container">
              <img src="/hero-mherub.svg" className="hero-image" alt="Mherub Ahsan – IT Systems, Cloud Engineering & AI" />
              <aside className="hero-bubble">
                IT systems · Cloud · Practical AI — find me at{' '}
                <a href="https://iamahsan.org">iamahsan.org</a>!
              </aside>
            </div>
          </div>
        </Hero>

        <section className="section-index">
          <Heading title="Latest" slug="/blog" buttonText="All Posts" />
          <Posts data={recent} detailed />
        </section>

        <section className="section-index">
          <Heading
            title="Shelves"
            slug="/shelves"
            buttonText="All Shelves"
            description="Hand-picked paths through everything I've written."
          />
          <div className="cards cards-half">
            {shelvesList.map((shelf) => (
              <Link
                className="card card-highlight card-shelf"
                to={`/shelves#${slugify(shelf.title)}`}
                key={shelf.title}
              >
                <div className="flex-space-between">
                  <div className="card-title">{shelf.title}</div>
                  <div className="chip">
                    <span className="chip-highlight">{shelf.links.length}</span>
                  </div>
                </div>
                <p>{shelf.description}</p>
              </Link>
            ))}
          </div>
        </section>

        <section className="section-index">
          <Heading
            title="Series"
            description="Some things I wrote span years or dozens of parts."
          />
          <div className="posts">
            {seriesList.map((series) => (
              <Post
                key={series.slug}
                detailed
                node={{
                  id: series.slug,
                  slug: series.slug,
                  title: series.title,
                  thumbnail: imagesByPath[series.icon],
                  description: series.description,
                }}
              />
            ))}
          </div>
        </section>

        <section>
          <Heading
            title="Projects"
            slug="/projects"
            buttonText="All Projects"
            description="Open-source projects I've worked on over the years."
            icon={github}
          />

          <div className="cards">
            {projectsList
              .filter((project) => project.highlight)
              .map((project) => {
                return (
                  <div className="card" key={`hightlight-${project.slug}`}>
                    <time>{project.date}</time>
                    <a
                      href={`https://github.com/mherub004/${project.slug}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {project.name}
                    </a>
                    <p>{project.tagline}</p>
                    <div className="card-links">
                      {project.writeup && (
                        <Link to={project.writeup}>Article</Link>
                      )}
                      {project.url && (
                        <a href={project.url} target="_blank" rel="noreferrer">
                          Demo
                        </a>
                      )}
                      <a
                        href={`https://github.com/mherub004/${project.slug}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Source
                      </a>
                    </div>
                  </div>
                )
              })}
          </div>
        </section>
      </PageLayout>
    </>
  )
}

Index.Layout = Layout

export const pageQuery = graphql`
  query IndexQuery {
    latestPosts: allMarkdownRemark(
      limit: 4
      sort: { frontmatter: { date: DESC } }
      filter: { frontmatter: { template: { eq: "post" } } }
    ) {
      edges {
        node {
          id
          fields {
            slug
          }
          frontmatter {
            date(formatString: "MMMM DD, YYYY")
            title
            tags
            categories
          }
        }
      }
    }
    postCount: allMarkdownRemark(
      filter: { frontmatter: { template: { eq: "post" } } }
    ) {
      totalCount
    }
  }
`
