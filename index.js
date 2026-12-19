import fs from 'node:fs'
import path from 'node:path'
import { marked } from 'marked'

export const sourceFolder = 'src'
export const outputFolder = 'dist'
const assetsFolder = path.join(sourceFolder, 'assets')
const outputAssets = path.join(outputFolder, 'assets')

// Both `npm run build` and `npm run watch` run these same steps.
export function buildSite() {
  console.log('Building site...')
  fs.mkdirSync(outputFolder, { recursive: true })

  buildPages()
  buildBlog()
  copyAssets()

  console.log(`Build complete: ${outputFolder}/`)
}

function buildPages() {
  const pagesFolder = path.join(sourceFolder, 'pages')

  for (const fileName of filesIn(pagesFolder, '.html')) {
    const template = fs.readFileSync(path.join(pagesFolder, fileName), 'utf8')
    writePage(path.join(outputFolder, fileName), template)
  }
}

function buildBlog() {
  const blogFolder = path.join(sourceFolder, 'blog')
  const outputBlog = path.join(outputFolder, 'blog')
  fs.mkdirSync(outputBlog, { recursive: true })

  for (const fileName of filesIn(blogFolder, '.md')) {
    const postName = path.parse(fileName).name
    const markdown = fs.readFileSync(path.join(blogFolder, fileName), 'utf8')
    const title = blogTitle(postName, markdown)
    const language = postName.endsWith('-uk') ? 'uk' : 'en'
    const content = marked.parse(markdown)

    writePage(path.join(outputBlog, `${postName}.html`), blogTemplate(title, content, language))
  }
}

function copyAssets() {
  fs.cpSync(assetsFolder, outputAssets, { recursive: true })
  // GitHub Pages needs this file to serve folders such as assets/_head/ as-is.
  fs.writeFileSync(path.join(outputFolder, '.nojekyll'), '')
}

function writePage(outputPath, template) {
  // A tag like <navmenu-x /> inserts src/components/navmenu-x.html. One pass only.
  const html = template.replace(/<(\w+-x) \/>/g, (tag, componentName) => {
    const componentPath = path.join(sourceFolder, 'components', `${componentName}.html`)
    return fs.readFileSync(componentPath, 'utf8')
  })

  fs.writeFileSync(outputPath, html, 'utf8')
}

function blogTitle(postName, markdown) {
  // Use the first level-one heading, or turn a file name like my-post into My Post.
  const heading = markdown.match(/^#\s+(.+)$/m)
  if (heading) return escapeHtml(heading[1].trim())

  const title = postName
    .split(/[-_]+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ')
  return escapeHtml(title || 'Blog')
}

function escapeHtml(text) {
  // A title is plain text, not HTML. Escape special characters before inserting it.
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function blogTemplate(title, content, language) {
  return `<!doctype html>
<html lang="${language}">
  <head>
    <title>${title}</title>
    <head-x />
    <layout-x />
    <blog-x />
    <gtm_head-x />
  </head>

  <body>
    <gtm_body-x />

    <header>
      <navmenu-x />
    </header>

    <main>
      <article>
        ${content}
      </article>
    </main>

    <footer>
      <footer-x />
    </footer>
  </body>
</html>
`
}

function filesIn(folder, ...extensions) {
  const entries = fs.readdirSync(folder, { withFileTypes: true })
  return entries
    .filter((entry) => entry.isFile() && extensions.includes(path.extname(entry.name).toLowerCase()))
    .map((entry) => entry.name)
}

if (import.meta.main) {
  // A full build starts fresh so deleted pages and assets aren't published again.
  fs.rmSync(outputFolder, { recursive: true, force: true })
  buildSite()
}
