import { watch } from 'node:fs/promises'
import browserSync from 'browser-sync'
import { buildSite, outputFolder, sourceFolder } from './index.js'

const serve = process.argv.includes('--serve')

// Finish generating the pages before the dev server starts serving them.
await buildSite()
if (serve) {
  browserSync.init({
    server: { baseDir: outputFolder, serveStaticOptions: { extensions: ['html'] } },
    port: 3000,
    open: false,
    notify: false,
  })
}

console.log(`Watching ${sourceFolder}/ for changes...`)

// Wait for each build to finish before starting the next one.
for await (const { filename } of watch(sourceFolder, { recursive: true })) {
  console.log(`Changed: ${filename ?? sourceFolder}`)
  try {
    await buildSite()
    if (serve) browserSync.reload()
  } catch (error) {
    console.error(error)
  }
}
