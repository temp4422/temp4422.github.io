// shortcut: subset parser (no tables, reference links, or raw HTML), extend or restore marked if posts need them

const headingRe = /^(#{1,6})\s+(.+)$/
const fenceOpenRe = /^(`{3,}|~{3,})\s*(\S*)\s*$/
const hrRe = /^\s*(?:-\s*){3,}$|^\s*(?:\*\s*){3,}$|^\s*(?:_\s*){3,}$/
const blockquoteRe = /^>\s?(.*)$/
const ulItemRe = /^[-*+]\s+(.*)$/
const olItemRe = /^(\d+)\.\s+(.*)$/
const indentedRe = /^(?: {2,}|\t)/

const isBlank = (line) => /^\s*$/.test(line)

export function escapeHtml(text) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export function parseMarkdown(markdown) {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n')
  const blocks = parseBlocks(lines)
  return blocks.length ? `${blocks.join('\n')}\n` : ''
}

function isBlockStart(line) {
  return (
    headingRe.test(line) ||
    fenceOpenRe.test(line) ||
    hrRe.test(line) ||
    blockquoteRe.test(line) ||
    ulItemRe.test(line) ||
    olItemRe.test(line)
  )
}

function parseBlocks(lines) {
  const blocks = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]

    if (isBlank(line)) {
      i += 1
      continue
    }

    const fence = line.match(fenceOpenRe)
    if (fence) {
      const fenceChar = fence[1][0]
      const closeRe = new RegExp(`^${fenceChar}{${fence[1].length},}\\s*$`)
      const lang = fence[2]
      const codeLines = []
      i += 1

      while (i < lines.length && !closeRe.test(lines[i])) {
        codeLines.push(lines[i])
        i += 1
      }
      if (i < lines.length) i += 1

      const classAttr = lang ? ` class="language-${escapeHtml(lang)}"` : ''
      const code = codeLines.length ? `${codeLines.join('\n')}\n` : ''
      blocks.push(`<pre><code${classAttr}>${escapeHtml(code)}</code></pre>`)
      continue
    }

    const heading = line.match(headingRe)
    if (heading) {
      const level = heading[1].length
      const text = heading[2].trim().replace(/\s+#+$/, '')
      blocks.push(`<h${level}>${parseInline(text)}</h${level}>`)
      i += 1
      continue
    }

    if (hrRe.test(line)) {
      blocks.push('<hr>')
      i += 1
      continue
    }

    if (blockquoteRe.test(line)) {
      const quoteLines = []
      while (i < lines.length) {
        const match = lines[i].match(blockquoteRe)
        if (!match) break
        quoteLines.push(match[1])
        i += 1
      }
      blocks.push(`<blockquote>\n${parseBlocks(quoteLines).join('\n')}\n</blockquote>`)
      continue
    }

    const ulStart = line.match(ulItemRe)
    const olStart = line.match(olItemRe)
    if (ulStart || olStart) {
      const isOrdered = Boolean(olStart)
      const itemRe = isOrdered ? olItemRe : ulItemRe
      const tag = isOrdered ? 'ol' : 'ul'
      const start = isOrdered ? Number(olStart[1]) : 1
      const startAttr = isOrdered && start !== 1 ? ` start="${start}"` : ''
      const items = []
      let loose = false

      while (i < lines.length) {
        const match = lines[i].match(itemRe)
        if (!match) break

        const content = isOrdered ? match[2] : match[1]
        const contentIndent = lines[i].length - content.length
        const itemLines = [content]
        i += 1

        while (i < lines.length) {
          if (isBlank(lines[i])) {
            let next = i + 1
            while (next < lines.length && isBlank(lines[next])) next += 1
            if (next >= lines.length) {
              i = next
              break
            }
            if (indentedRe.test(lines[next])) {
              loose = true
              itemLines.push('')
              i = next
              continue
            }
            if (itemRe.test(lines[next])) {
              loose = true
              i = next
              break
            }
            i = next
            break
          }

          if (indentedRe.test(lines[i])) {
            itemLines.push(stripIndent(lines[i], contentIndent))
            i += 1
            continue
          }

          if (isBlockStart(lines[i])) break

          itemLines.push(lines[i])
          i += 1
        }

        items.push(itemLines)
      }

      const renderedItems = items.map((itemLines) => {
        const body = parseBlocks(itemLines).join('\n')
        return `<li>${loose ? body : body.replace(/^<p>([\s\S]*?)<\/p>/, '$1')}</li>`
      })
      blocks.push(`<${tag}${startAttr}>\n${renderedItems.join('\n')}\n</${tag}>`)
      continue
    }

    const paraLines = []
    while (i < lines.length && !isBlank(lines[i]) && !isBlockStart(lines[i])) {
      paraLines.push(lines[i])
      i += 1
    }
    blocks.push(`<p>${parseInline(paraLines.join('\n'))}</p>`)
  }

  return blocks
}

function stripIndent(line, maxSpaces) {
  if (line.startsWith('\t')) return line.slice(1)
  const leadingSpaces = line.length - line.trimStart().length
  return line.slice(Math.min(leadingSpaces, maxSpaces))
}

function parseInline(text) {
  const placeholders = []
  const stash = (html) => {
    const id = placeholders.length
    placeholders.push(html)
    return `\x00${id}\x00`
  }

  let out = text.replace(/`([^`\n]+)`/g, (_, code) => stash(`<code>${escapeHtml(code)}</code>`))
  out = out.replace(/!\[([^\]]*)\]\(((?:[^\s()]|\([^\s()]*\))*)\)/g, (_, alt, src) =>
    stash(`<img src="${safeUrl(src)}" alt="${escapeHtml(alt)}">`)
  )
  out = out.replace(/\[([^\]]*)\]\(((?:[^\s()]|\([^\s()]*\))*)\)/g, (_, label, href) =>
    stash(`<a href="${safeUrl(href)}">${formatEmphasis(escapeHtml(label))}</a>`)
  )

  out = formatEmphasis(escapeHtml(out))

  const restore = (value) =>
    value.replace(/\x00(\d+)\x00/g, (_, id) => restore(placeholders[Number(id)]))
  return restore(out)
}

function safeUrl(url) {
  const trimmed = url.trim()
  if (/^(?:javascript|vbscript|data):/i.test(trimmed)) return ''
  return escapeHtml(trimmed)
}

function formatEmphasis(text) {
  return text
    .replace(/\*\*\*(?!\s)((?:(?!\*\*\*).)+?)(?<!\s)\*\*\*/g, '<strong><em>$1</em></strong>')
    .replace(/\*\*(?!\s)((?:(?!\*\*).)+?)(?<!\s)\*\*/g, '<strong>$1</strong>')
    .replace(/(?<!\*)\*(?!\s)((?:(?!\*).)+?)(?<!\s)\*(?!\*)/g, '<em>$1</em>')
    .replace(
      /(?<![\p{L}\p{N}_])__(?!\s)((?:(?!__).)+?)(?<!\s)__(?![\p{L}\p{N}_])/gu,
      '<strong>$1</strong>'
    )
    .replace(
      /(?<![\p{L}\p{N}_])_(?!\s)((?:(?!_).)+?)(?<!\s)_(?![\p{L}\p{N}_])/gu,
      '<em>$1</em>'
    )
    .replace(/~~(?!\s)((?:(?!~~).)+?)(?<!\s)~~/g, '<del>$1</del>')
}
