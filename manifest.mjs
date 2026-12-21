export const maxEntries = 32
const keys = (obj, list) => {
  if (!obj || Array.isArray(obj) || typeof obj !== 'object')
    throw Error('Expected a manifest object.')
  for (const key of Object.keys(obj))
    if (!list.split(' ').includes(key)) throw Error('Unknown field “' + key.slice(0, 50) + '”.')
}
function check(ok, message) {
  if (!ok) throw Error(message)
}
const plain = (s, n) =>
  typeof s === 'string' &&
  s.trim().length &&
  s.length <= n &&
  !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(s)
const color = (s) => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s)
const range = (v, min, max) => Number.isFinite(v) && v >= min && v <= max
const whole = (v, min, max) => Number.isInteger(v) && range(v, min, max)
const slug = (s) => typeof s === 'string' && /^[a-z][a-z0-9-]{0,39}$/.test(s)
export function endpoint(value) {
  check(
    plain(value, 240) && /^https?:\/\/[^\s\\?#]+$/i.test(value),
    'Enter a public HTTPS URL without query parameters.',
  )
  const u = new URL(value)
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)
  check(
    !u.username && !u.password && (u.protocol === 'https:' || (local && u.protocol === 'http:')),
    'Use HTTPS without credentials. HTTP is available for localhost.',
  )
  return u.href.replace(/\/$/, '')
}
export function validate(m) {
  keys(m, 'api id version name author description website network provider')
  check(m.api === 1, 'Use TxStreet mod API 1.')
  check(slug(m.id), 'Use a lowercase id with letters, numbers or hyphens (max 40).')
  check(
    typeof m.version === 'string' && /^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(m.version),
    'Use a version like 1.0.0.',
  )
  for (const [key, n] of Object.entries({ name: 50, author: 50, description: 240 }))
    check(plain(m[key], n), 'Provide ' + key + ' (up to ' + n + ' characters).')
  if ('website' in m)
    check(endpoint(m.website).startsWith('https://'), 'Use an HTTPS project link.')
  if ('network' in m) {
    const n = m.network
    keys(n, 'symbol name color relay glyph feeUnit sizeUnit pollMs shops')
    check(
      typeof n.symbol === 'string' &&
        /^[a-z][a-z0-9]{1,9}$/.test(n.symbol) &&
        !['btc', 'eth', 'ltc', 'arb', 'base', 'arbi', 'arbitrum'].includes(n.symbol),
      'Choose a new lowercase network symbol (2–10 characters).',
    )
    check(plain(n.name, 40) && color(n.color), 'Provide network name and #RRGGBB color.')
    endpoint(n.relay)
    for (const key of ['glyph', 'feeUnit', 'sizeUnit'])
      if (key in n)
        check(plain(n[key], key === 'glyph' ? 3 : 24), 'Provide a short network ' + key + '.')
    if ('pollMs' in n) check(whole(n.pollMs, 1000, 60000), 'Use a pollMs between 1000 and 60000.')
    if ('shops' in n) {
      check(
        Array.isArray(n.shops) && n.shops.length > 0 && n.shops.length <= 18,
        'Provide 1–18 shops.',
      )
      const ids = new Set()
      for (const shop of n.shops) {
        keys(shop, 'id name color icon')
        check(
          slug(shop.id) &&
            !ids.has(shop.id) &&
            plain(shop.name, 40) &&
            (!('color' in shop) || color(shop.color)) &&
            (!('icon' in shop) || plain(shop.icon, 3)),
          'Each shop needs a unique lowercase id, name and optional #RRGGBB color or short icon.',
        )
        ids.add(shop.id)
      }
    }
  }
  if ('provider' in m) {
    keys(m.provider, 'relay source pollMs')
    endpoint(m.provider.relay)
    check(
      slug(m.provider.source) && whole(m.provider.pollMs, 1000, 60000),
      'Provide an Ethereum source id and pollMs from 1000–60000.',
    )
  }
  check(
    new TextEncoder().encode(JSON.stringify(m)).length <= 16384,
    'Keep the manifest under 16 KB.',
  )
  return m
}
export function conflicts(a, b) {
  const hits = []
  for (const key of a.exclusive ?? []) if (b.exclusive?.includes(key)) hits.push(key)
  const replacesScene = (m) =>
    m.provides?.includes('txstreet.lane@1') && !m.code?.includes('scene@1')
  const needsScene = (m) => m.code?.includes('layer') || m.code?.includes('theme')
  if ((replacesScene(a) && needsScene(b)) || (replacesScene(b) && needsScene(a)))
    hits.push('incompatible street renderer (Scene API 1 required)')
  for (const key of a.provides ?? []) if (b.provides?.includes(key)) hits.push(key)
  for (const hook of ['rank', 'estimateGas', 'theme'])
    if (a.code?.includes(hook) && b.code?.includes(hook)) hits.push(hook)
  if (a.network && a.network.symbol === b.network?.symbol) hits.push(a.network.symbol.toUpperCase())
  return hits
}
export function collisions(installed, m) {
  return installed
    .filter((x) => x.enabled && x.mod.id !== m.id)
    .flatMap((x) => {
      const effects = conflicts(x.mod, m)
      return effects.length ? [{ name: x.mod.name, id: x.mod.id, effects }] : []
    })
}
// Only disable the exact conflicts the user reviewed.
export function activate(installed, item, approved = []) {
  const clashes = collisions(installed, item.mod)
  check(
    clashes.every((c) => approved.includes(c.id)),
    'Review conflicting mods before enabling.',
  )
  check(
    installed.length < maxEntries || installed.some((x) => x.mod.id === item.mod.id),
    'Remove a mod first. The limit is 32.',
  )
  return [
    ...installed
      .filter((x) => x.mod.id !== item.mod.id)
      .map((x) => (clashes.some((c) => c.id === x.mod.id) ? { ...x, enabled: false } : x)),
    { ...item, enabled: true },
  ]
}
