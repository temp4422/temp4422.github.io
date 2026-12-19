// shortcut: checks JS syntax, package.json, and KISS-X tags only; add ESLint if style/unused-var rules are needed
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

export function lint(root = '.') {
  const errors = []

  const jsFiles = listFiles(root, '.js')
  for (const file of jsFiles) {
    const fullPath = path.join(root, file)
    try {
      execFileSync(process.execPath, ['--check', fullPath], { stdio: 'pipe' })
    } catch (error) {
      errors.push(error.stderr?.toString().trim() || error.message)
    }
  }

  const pkgPath = path.join(root, 'package.json')
  if (fs.existsSync(pkgPath)) {
    try {
      JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
    } catch (error) {
      errors.push(`package.json: ${error.message}`)
    }
  }

  const pagesDir = path.join(root, 'src', 'pages')
  const componentsDir = path.join(root, 'src', 'components')
  const pageFiles = listFiles(pagesDir, '.html')
  const componentFiles = listFiles(componentsDir, '.html')

  for (const file of pageFiles) {
    const fullPath = path.join(pagesDir, file)
    const relPath = path.join('src', 'pages', file)
    const html = stripComments(fs.readFileSync(fullPath, 'utf8'))
    for (const match of html.matchAll(/<(\w+-x)([^>]*)>/g)) {
      const name = match[1]
      if (match[0] !== `<${name} />`) {
        errors.push(`${relPath}: invalid KISS-X tag "${match[0]}" (expected "<${name} />")`)
      } else if (!fs.existsSync(path.join(componentsDir, `${name}.html`))) {
        errors.push(`${relPath}: missing component src/components/${name}.html`)
      }
    }
  }

  for (const file of componentFiles) {
    const fullPath = path.join(componentsDir, file)
    const relPath = path.join('src', 'components', file)
    const html = stripComments(fs.readFileSync(fullPath, 'utf8'))
    for (const match of html.matchAll(/<(\w+-x)([^>]*)>/g)) {
      errors.push(`${relPath}: nested component "${match[0]}" is not supported inside components`)
    }
  }

  return { errors, jsCount: jsFiles.length, htmlCount: pageFiles.length + componentFiles.length }
}

function listFiles(dir, ext) {
  if (!fs.existsSync(dir)) return []
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && path.extname(entry.name).toLowerCase() === ext)
    .map((entry) => entry.name)
    .sort()
}

function stripComments(html) {
  return html.replace(/<!--[\s\S]*?-->/g, '')
}

if (import.meta.main) {
  const { errors, jsCount, htmlCount } = lint()
  if (errors.length > 0) {
    for (const error of errors) console.error(error)
    process.exit(1)
  }
  console.log(`Lint passed (${jsCount} JS, ${htmlCount} HTML).`)
}
