import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { outputFolder } from './index.js'

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.glb': 'model/gltf-binary',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
}

const reloadScript = '<script>new EventSource("/__reload").onmessage=()=>location.reload()</script>'

export function startServer({
  root = outputFolder,
  port = Number(process.env.PORT) || 3000,
  liveReload = false,
} = {}) {
  const rootDir = path.resolve(root)
  const clients = new Set()

  const server = http.createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('Method Not Allowed')
      return
    }

    let pathname
    try {
      pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname)
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('Bad Request')
      return
    }

    if (pathname.includes('\0')) {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('Bad Request')
      return
    }

    if (liveReload && pathname === '/__reload') {
      if (req.method === 'HEAD') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream' })
        res.end()
        return
      }
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      })
      res.write(': connected\n\n')
      clients.add(res)
      res.on('close', () => clients.delete(res))
      return
    }

    const filePath = resolveFile(rootDir, pathname)
    if (!filePath) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('Not Found')
      return
    }

    const ext = path.extname(filePath).toLowerCase()
    const contentType = mimeTypes[ext] ?? 'application/octet-stream'

    try {
      if (liveReload && ext === '.html') {
        const html = injectReloadScript(fs.readFileSync(filePath, 'utf8'))
        const body = Buffer.from(html, 'utf8')
        res.writeHead(200, {
          'Content-Type': contentType,
          'Content-Length': body.length,
          'Cache-Control': 'no-cache',
        })
        res.end(req.method === 'HEAD' ? undefined : body)
        return
      }

      const { size } = fs.statSync(filePath)
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': size,
        'Cache-Control': 'no-cache',
      })
      if (req.method === 'HEAD') {
        res.end()
        return
      }

      const stream = fs.createReadStream(filePath)
      stream.on('error', (error) => {
        if (!res.headersSent) {
          const status = error.code === 'ENOENT' ? 404 : 500
          res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' })
          res.end(status === 404 ? 'Not Found' : 'Internal Server Error')
        } else {
          res.destroy(error)
        }
      })
      stream.pipe(res)
    } catch (error) {
      const status = error.code === 'ENOENT' ? 404 : 500
      res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end(status === 404 ? 'Not Found' : 'Internal Server Error')
    }
  })

  let currentPort = port
  let retries = 0
  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE' && currentPort !== 0 && !process.env.PORT && retries < 20) {
      retries += 1
      currentPort += 1
      server.listen(currentPort)
      return
    }
    throw error
  })

  server.on('listening', () => {
    console.log(`Serving ${root}/ at http://localhost:${server.address().port}`)
  })

  server.listen(currentPort)

  function reload() {
    for (const client of clients) {
      if (client.writableEnded || client.destroyed) {
        clients.delete(client)
        continue
      }
      try {
        client.write('data: reload\n\n')
      } catch {
        clients.delete(client)
      }
    }
  }

  function close() {
    for (const client of clients) client.end()
    clients.clear()
    server.closeAllConnections?.()
    return new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()))
    })
  }

  return { server, reload, close }
}

function resolveFile(rootDir, pathname) {
  const target = path.resolve(rootDir, `.${pathname}`)
  // Include path.sep so sibling directories like dist-secret don't match dist.
  if (target !== rootDir && !target.startsWith(rootDir + path.sep)) return null

  const candidates = [target, path.join(target, 'index.html')]
  if (target !== rootDir && !pathname.endsWith('/')) {
    candidates.push(`${target}.html`)
  }

  return candidates.find(isFile) ?? null
}

function isFile(filePath) {
  try {
    return fs.statSync(filePath).isFile()
  } catch {
    return false
  }
}

function injectReloadScript(html) {
  const index = html.toLowerCase().lastIndexOf('</body>')
  if (index === -1) return html + reloadScript
  return `${html.slice(0, index)}${reloadScript}${html.slice(index)}`
}

if (import.meta.main) {
  if (!fs.existsSync(outputFolder)) {
    console.warn(`Warning: ${outputFolder}/ does not exist yet. Run "npm run build" first.`)
  }
  startServer()
}
