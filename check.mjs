// Check layout without importing third-party code.
import { readFileSync, readdirSync, lstatSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export function checkExtensions(root) {
  const dir = join(root, 'extensions')
  const ids = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
  for (const id of ids) {
    if (!/^[a-z][a-z0-9-]{0,39}$/.test(id)) throw Error('Invalid extension folder ' + id)
    const path = join(dir, id, 'index.ts')
    if (!lstatSync(path).isFile() || !readFileSync(path, 'utf8').trim())
      throw Error('Missing source in ' + id)
  }
  const featured = JSON.parse(readFileSync(join(dir, 'featured.json'), 'utf8'))
  if (
    !Array.isArray(featured) ||
    new Set(featured).size !== featured.length ||
    featured.some((id) => !ids.includes(id))
  )
    throw Error('Check extensions/featured.json.')
  return ids
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(
    'Extensions:',
    checkExtensions(fileURLToPath(new URL('.', import.meta.url))).join(', '),
  )
}
