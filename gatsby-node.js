const path = require('path')

// Helpers
function slugify(str) {
  return (
    str &&
    str
      .match(
        /[A-Z]{2,}(?=[A-Z][a-z]+[0-9]*|\b)|[A-Z]?[a-z]+[0-9]*|[A-Z]|[0-9]+/g
      )
      .map((x) => x.toLowerCase())
      .join('-')
  )
}

const createPages = async ({ graphql, actions }) => {
  const { createPage } = actions

  const blogPage = path.resolve('./src/templates/post.js')
  const pagePage = path.resolve('./src/templates/page.js')
  const tagPage = path.resolve('./src/templates/topic.js')
  const categoryPage = path.resolve('./src/templates/category.js')
  const seriesPage = path.resolve('./src/templates/series.js')

  const result = await graphql(
    `
      {
        allMarkdownRemark(sort: { frontmatter: { date: DESC } }) {
          edges {
            node {
              id
              frontmatter {
                title
                tags
                categories
                template
                series
              }
              fields {
                slug
              }
            }
          }
        }
      }
    `
  )

  if (result.errors) {
    throw result.errors
  }

  const all = result.data.allMarkdownRemark.edges
  const posts = all.filter((post) => post.node.frontmatter.template === 'post')
  const pages = all.filter((post) => post.node.frontmatter.template === 'page')
  const tagSet = new Set()
  const categorySet = new Set()
  const seriesSet = new Set()

  // =====================================================================================
  // Posts
  // =====================================================================================

  posts.forEach((post, i) => {
    const previous = i === posts.length - 1 ? null : posts[i + 1].node
    const next = i === 0 ? null : posts[i - 1].node

    if (post.node.frontmatter.tags) {
      post.node.frontmatter.tags.forEach((tag) => {
        tagSet.add(tag)
      })
    }

    if (post.node.frontmatter.categories) {
      post.node.frontmatter.categories.forEach((category) => {
        categorySet.add(category)
      })
    }

    if (post.node.frontmatter.series) {
      seriesSet.add(post.node.frontmatter.series)
    }

    createPage({
      path: post.node.fields.slug,
      component: blogPage,
      context: {
        slug: post.node.fields.slug,
        previous,
        next,
      },
    })
  })

  // =====================================================================================
  // Pages
  // =====================================================================================

  pages.forEach((page) => {
    createPage({
      path: page.node.fields.slug,
      component: pagePage,
      context: {
        slug: page.node.fields.slug,
        thumbnail: page.node.frontmatter.thumbnail,
      },
    })
  })

  // =====================================================================================
  // Tags
  // =====================================================================================

  const tagList = Array.from(tagSet)
  tagList.forEach((tag) => {
    createPage({
      path: `/topics/${slugify(tag)}/`,
      component: tagPage,
      context: {
        tag,
      },
    })
  })

  // =====================================================================================
  // Categories
  // =====================================================================================

  const categoryList = Array.from(categorySet)
  categoryList.forEach((category) => {
    createPage({
      path: `/categories/${slugify(category)}/`,
      component: categoryPage,
      context: {
        category,
      },
    })
  })

  // =====================================================================================
  // Series
  // =====================================================================================

  const seriesList = Array.from(seriesSet)
  seriesList.forEach((series) => {
    createPage({
      // Lowercase first: slugify splits camelCase, so "JavaScript" would
      // otherwise become "java-script"
      path: `/series/${slugify(series.toLowerCase())}/`,
      component: seriesPage,
      context: {
        series,
      },
    })
  })
}

const createNode = ({ node, actions, getNode }) => {
  const { createNodeField } = actions

  // =====================================================================================
  // Slugs
  // =====================================================================================

  let slug
  if (node.internal.type === 'MarkdownRemark') {
    const fileNode = getNode(node.parent)
    const parsedFilePath = path.parse(fileNode.relativePath)

    if (Object.prototype.hasOwnProperty.call(node.frontmatter, 'slug')) {
      slug = `/${node.frontmatter.slug}/`
    } else {
      slug = `/${parsedFilePath.dir}/`
    }

    createNodeField({
      name: 'slug',
      node,
      value: slug,
    })
  }
}

// Declare optional frontmatter fields so queries stay valid even when no
// content file currently sets them
exports.createSchemaCustomization = ({ actions }) => {
  actions.createTypes(`
    type MarkdownRemarkFrontmatter {
      htmlTitle: String
      format: String
      dated: Boolean
      series: String
      updated: Date @dateformat
      title: String
      date: Date @dateformat
      template: String
      tags: [String]
      categories: [String]
      description: String
      thumbnail: String
      comments_off: Boolean
    }
  `)
}

exports.createPages = createPages
exports.onCreateNode = createNode

// jsdom is only used at build/runtime in Node for HTML sanitisation; never
// bundle it (or its Node built-ins) into the browser or SSR bundles.
exports.onCreateWebpackConfig = ({ stage, actions }) => {
  const nodeStages = ['build-html', 'develop-html']

  if (nodeStages.includes(stage)) {
    // The SSR/HTML bundle runs in Node, where these are available natively.
    // Excluding them (and jsdom) keeps webpack from trying to bundle Node
    // built-ins that don't resolve in the browser.
    const nodeBuiltins = [
      'fs', 'path', 'stream', 'http', 'https', 'url', 'util', 'zlib',
      'crypto', 'buffer', 'assert', 'events', 'os', 'querystring',
      'string_decoder', 'net', 'tls', 'child_process', 'worker_threads',
      'vm', 'sqlite',
    ]
    actions.setWebpackConfig({
      externals: [
        { jsdom: 'commonjs jsdom' },
        ...nodeBuiltins.map((m) => ({ [m]: `commonjs ${m}`, [`node:${m}`]: `commonjs node:${m}` })),
      ],
    })
  }

  if (stage === 'build-javascript' || stage === 'develop') {
    actions.setWebpackConfig({
      externals: {
        jsdom: 'commonjs jsdom',
      },
    })
  }
}
