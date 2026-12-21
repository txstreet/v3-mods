import { parseEffect, effectSource } from './effects.mjs'
// Shared by the catalog build, browser imports, saved installations and author CLI.
export const maxEntries = 32
export const maxBytes = 256 * 1024
const keys = (obj, list) => {
  if (!obj || Array.isArray(obj) || typeof obj !== 'object') throw Error('Expected a JSON object.')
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
export const slots = ['companion', 'ring', 'tint', 'scale', 'label']
function companion(c) {
  keys(c, 'shapes motion count')
  check(
    ['waddle', 'float'].includes(c.motion) && whole(c.count, 1, 3),
    'Use waddle or float with 1–3 companions.',
  )
  check(Array.isArray(c.shapes) && whole(c.shapes.length, 1, 24), 'Provide 1–24 shapes.')
  for (const row of c.shapes) {
    check(Array.isArray(row), 'Each shape must be an array.')
    const [kind, fill, ...xy] = row
    check(
      color(fill) &&
        xy.every((v) => range(v, 0, 32)) &&
        ((kind === 'oval' && xy.length === 4 && xy[2] > 0 && xy[3] > 0) ||
          (kind === 'poly' && whole(xy.length, 6, 24) && xy.length % 2 === 0)),
      'Use oval or poly, a hex color and coordinates from 0 to 32.',
    )
  }
}
function visual(v) {
  keys(v, 'chains oneIn minimumFee minimumSize ' + slots.join(' '))
  check(
    Array.isArray(v.chains) &&
      v.chains.length &&
      v.chains.every((c) => ['eth', 'btc', 'ltc'].includes(c)) &&
      new Set(v.chains).size === v.chains.length,
    'Choose unique chains from eth, btc and ltc.',
  )
  check(
    slots.some((k) => k in v),
    'Choose at least one visual effect.',
  )
  if ('oneIn' in v) check(whole(v.oneIn, 1, 100000), 'oneIn must be 1–100000.')
  if ('minimumFee' in v) check(range(v.minimumFee, 0, 1e9), 'Invalid minimumFee.')
  if ('minimumSize' in v) check(whole(v.minimumSize, 1, 5), 'minimumSize must be 1–5.')
  for (const k of ['ring', 'tint']) if (k in v) check(color(v[k]), 'Use #RRGGBB for ' + k + '.')
  if ('scale' in v) check(range(v.scale, 0.85, 1.2), 'scale must be 0.85–1.2.')
  if ('label' in v) check(['fee', 'size'].includes(v.label), 'Use fee or size for label.')
  if ('companion' in v) companion(v.companion)
}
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
export function validate(m, native = false) {
  keys(m, 'api id version name author description website visual network provider effect')
  check(m.api === 1, 'Use TxStreet mod API 1.')
  check(slug(m.id), 'Use a lowercase id with letters, numbers or hyphens (max 40).')
  check(
    typeof m.version === 'string' && /^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(m.version),
    'Use a version like 1.0.0.',
  )
  for (const [key, n] of Object.entries({ name: 50, author: 50, description: 240 }))
    check(plain(m[key], n), 'Provide ' + key + ' (up to ' + n + ' characters).')
  check(
    native === true || ['effect', 'visual', 'provider', 'network'].some((k) => k in m),
    'Include effect, visual, network or provider.',
  )
  if ('effect' in m) {
    check(
      !native && !m.network && !m.visual && !m.provider,
      'Keep street effects separate from other capabilities.',
    )
    const plan = parseEffect(m.effect)
    check(
      plan.id === m.id && plan.name === m.name,
      'Match the street effect id and name to its listing.',
    )
  }
  if ('website' in m)
    check(endpoint(m.website).startsWith('https://'), 'Use an HTTPS project link.')
  if ('visual' in m) visual(m.visual)
  if ('network' in m) {
    const n = m.network
    keys(n, 'symbol name color relay')
    check(
      typeof n.symbol === 'string' &&
        /^[a-z][a-z0-9]{1,9}$/.test(n.symbol) &&
        !['btc', 'eth', 'ltc', 'arb', 'base'].includes(n.symbol),
      'Choose a new lowercase network symbol (2–10 characters).',
    )
    check(plain(n.name, 40) && color(n.color), 'Provide network name and #RRGGBB color.')
    endpoint(n.relay)
  }
  if ('provider' in m) {
    keys(m.provider, 'relay source pollMs')
    endpoint(m.provider.relay)
    check(
      slug(m.provider.source) && whole(m.provider.pollMs, 1000, 60000),
      'Provide an Ethereum source id and pollMs from 1000–60000.',
    )
  }
  check(new TextEncoder().encode(JSON.stringify(m)).length <= 16384, 'Keep each mod under 16 KB.')
  return m
}
export function pastedMod(answer) {
  const effect = effectSource(answer)
  const { id, name, interval, kind, cues } = parseEffect(effect)
  return validate({
    api: 1,
    id,
    name,
    author: 'Local creator',
    version: '1.0.0',
    effect,
    description:
      'One visible ' +
      kind +
      ' every ' +
      interval +
      's · ' +
      cues
        .map((c) => c.op + ' ' + c.duration + 's')
        .join(', ')
        .slice(0, 180),
  })
}
export function parseCatalog(text) {
  check(
    typeof text === 'string' && new TextEncoder().encode(text).length <= maxBytes,
    'Repository exceeds 256 KB.',
  )
  const json = JSON.parse(text)
  if (!json || !Object.hasOwn(json, 'mods')) return [validate(json)]
  keys(json, 'mods')
  check(
    Array.isArray(json.mods) && whole(json.mods.length, 0, maxEntries),
    'Use at most 32 mods per catalog.',
  )
  const ids = new Set()
  return json.mods.map((m) => {
    validate(m)
    check(!ids.has(m.id), 'Duplicate mod id ' + m.id + '.')
    ids.add(m.id)
    return m
  })
}
export function conflicts(a, b) {
  const hits = []
  for (const key of a.exclusive ?? []) if (b.exclusive?.includes(key)) hits.push(key)
  const replacesScene = (m) =>
    m.provides?.includes('txstreet.lane@1') && !m.code?.includes('scene@1')
  const needsScene = (m) => !!m.effect || m.code?.includes('layer') || m.code?.includes('theme')
  if ((replacesScene(a) && needsScene(b)) || (replacesScene(b) && needsScene(a)))
    hits.push('incompatible street renderer (Scene API 1 required)')
  for (const key of a.provides ?? []) if (b.provides?.includes(key)) hits.push(key)
  for (const hook of ['rank', 'estimateGas', 'theme'])
    if (a.code?.includes(hook) && b.code?.includes(hook)) hits.push(hook)
  if (a.network && a.network.symbol === b.network?.symbol) hits.push(a.network.symbol.toUpperCase())
  if (a.visual && b.visual) {
    const common = a.visual.chains.filter((c) => b.visual.chains.includes(c))
    for (const key of slots)
      if (common.length && key in a.visual && key in b.visual)
        hits.push(common.join('/').toUpperCase() + ' ' + key)
  }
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
