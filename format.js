// shortcut: normalizes EOL, trailing whitespace, EOF newline, and package.json indent; add Prettier if full AST formatting is needed
import fs from 'node:fs'
import path from 'node:path'

export function format(root = '.', { check = false } = {}) {
  const files = collectFiles(root)
  const changed = []

  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, 'utf8')
    let formatted

    if (path.basename(filePath) === 'package.json') {
      formatted = `${JSON.stringify(JSON.parse(raw), null, 2)}\n`
    } else {
      formatted = raw.replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '')
      if (formatted.length > 0) formatted = formatted.replace(/\n*$/, '\n')
    }

    if (formatted !== raw) {
      changed.push(path.relative(root, filePath))
      if (!check) fs.writeFileSync(filePath, formatted, 'utf8')
    }
  }

  return { changed, total: files.length }
}

function collectFiles(root) {
  const files = listFiles(root, '.js').map((name) => path.join(root, name))

  for (const name of ['package.json', 'README.md']) {
    const fullPath = path.join(root, name)
    if (fs.existsSync(fullPath)) files.push(fullPath)
  }

  const dirs = [
    [path.join(root, 'src', 'pages'), '.html'],
    [path.join(root, 'src', 'components'), '.html'],
    [path.join(root, 'src', 'blog'), '.md'],
  ]
  for (const [dir, ext] of dirs) {
    for (const name of listFiles(dir, ext)) {
      files.push(path.join(dir, name))
    }
  }

  return files
}

function listFiles(dir, ext) {
  if (!fs.existsSync(dir)) return []
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && path.extname(entry.name).toLowerCase() === ext)
    .map((entry) => entry.name)
    .sort()
}

if (import.meta.main) {
  const check = process.argv.includes('--check')
  const { changed, total } = format('.', { check })

  if (check && changed.length > 0) {
    console.error(`Files needing formatting (${changed.length}):`)
    for (const file of changed) console.error(`  ${file}`)
    process.exit(1)
  }

  if (changed.length > 0) {
    console.log(`Formatted ${changed.length} of ${total} files.`)
  } else {
    console.log(`All ${total} files already formatted.`)
  }
}
