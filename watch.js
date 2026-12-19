import { watch } from 'node:fs/promises'
import { buildSite, sourceFolder } from './index.js'
import { startServer } from './serve.js'

const serve = process.argv.includes('--serve')

// Finish generating the pages before the dev server starts serving them.
buildSite()
const devServer = serve ? startServer({ liveReload: true }) : null

console.log(`Watching ${sourceFolder}/ for changes...`)

// Wait for each build to finish before starting the next one.
for await (const { filename } of watch(sourceFolder, { recursive: true })) {
  console.log(`Changed: ${filename ?? sourceFolder}`)
  try {
    buildSite()
    devServer?.reload()
  } catch (error) {
    console.error(error)
  }
}
