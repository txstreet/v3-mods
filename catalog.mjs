import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseCatalog } from './manifest.mjs'
const read = (file) => readFileSync(file, 'utf8')
const encode = (data) => JSON.stringify(data, null, 2) + '\n'
export function readRelease(root) {
  const mods = parseCatalog(read(join(root, 'txstreet.json')))
  const featured = JSON.parse(read(join(root, 'featured.json')))
  if (
    !Array.isArray(featured) ||
    new Set(featured).size !== featured.length ||
    featured.some((id) => !mods.some((m) => m.id === id))
  )
    throw Error('Every featured id must occur once and belong to the catalog.')
  return { mods, featured }
}
function newer(a, b) {
  const next = a.split('.').map(Number)
  const prev = b.split('.').map(Number)
  const i = next.findIndex((n, i) => n !== prev[i])
  return i >= 0 && next[i] > prev[i]
}
// Take an explicit, reviewed snapshot. Featured placement belongs to each
// release independently, even when the author also runs a catalog.
export function promote(root, file, args) {
  const { mods, featured } = readRelease(root)
  const entries = parseCatalog(read(file))
  const flags = args.filter((s) => s.startsWith('--'))
  const ids = args.filter((s) => !s.startsWith('--'))
  if (flags.some((f) => !['--feature', '--update', '--dry-run'].includes(f)) || ids.length > 1)
    throw Error('Use file [id] [--feature] [--update] [--dry-run].')
  const picked = ids.length
    ? entries.find((m) => m.id === ids[0])
    : entries.length === 1
      ? entries[0]
      : null
  if (!picked) throw Error('Select one id from the input catalog.')
  const existing = mods.findIndex((m) => m.id === picked.id)
  if (existing < 0) mods.push(picked)
  else if (encode(mods[existing]) !== encode(picked)) {
    if (!flags.includes('--update') || !newer(picked.version, mods[existing].version))
      throw Error('ID already in use. Review a higher version and pass --update to replace it.')
    mods[existing] = picked
  }
  const catalog = encode({ mods })
  parseCatalog(catalog)
  const order = flags.includes('--feature')
    ? [picked.id, ...featured.filter((id) => id !== picked.id)]
    : featured
  if (!flags.includes('--dry-run')) {
    writeFileSync(join(root, 'txstreet.json'), catalog)
    if (order !== featured) writeFileSync(join(root, 'featured.json'), encode(order))
  }
  return {
    id: picked.id,
    version: picked.version,
    author: picked.author,
    website: picked.website,
    feeds: [picked.provider?.relay, picked.network?.relay].filter(Boolean),
    featured: order.includes(picked.id),
    dryRun: flags.includes('--dry-run'),
  }
}
