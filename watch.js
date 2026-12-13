import { watch } from 'node:fs/promises'
import { buildSite, sourceFolder } from './index.js'

await buildSite()
console.log(`Watching ${sourceFolder}/ for changes...`)

// Wait for each build to finish before starting the next one.
for await (const { filename } of watch(sourceFolder, { recursive: true })) {
  console.log(`Changed: ${filename ?? sourceFolder}`)
  try {
    await buildSite()
  } catch (error) {
    console.error(error)
  }
}
