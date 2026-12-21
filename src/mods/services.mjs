// Major versions coexist. A mod only becomes active when *all* its declared
// dependencies are ready. This makes missing, transitively missing and cyclic
// dependencies safe regardless of installation order.
export const coreKeys = [
  'txstreet.route@1',
  'txstreet.lane@1',
  'txstreet.blocks@1',
  'txstreet.pool@1',
  'txstreet.reconcile@1',
  'txstreet.forecast@1',
  'txstreet.inventory@1',
  'txstreet.seating@1',
]
// Only a replacement renderer can promise to host other mods' layers.
// An ordinary layer may repeat the version without making that promise.
export function sceneCapabilities(provides, sceneApi) {
  if (sceneApi === undefined) return []
  if (sceneApi !== 1)
    throw Error(
      'Unsupported sceneApi. Omit it for ordinary mods. Only compatible lane renderers use sceneApi: 1.',
    )
  return provides.includes('txstreet.lane@1') ? ['scene@1'] : []
}

export function checkContracts(gives, needs) {
  for (const key of [...gives, ...needs]) {
    if (
      typeof key !== 'string' ||
      !/^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+@[1-9][0-9]*$/.test(key) ||
      (key.startsWith('txstreet.') && !coreKeys.includes(key))
    )
      throw Error('Invalid service or unsupported core API ' + key)
  }
}
export function resolveMods(mods) {
  const ready = [],
    keys = new Set(coreKeys)
  let pending = mods
  while (pending.length) {
    const next = []
    for (const m of pending) {
      if (m.requires?.some((k) => !keys.has(k))) {
        next.push(m)
        continue
      }
      for (const key of m.provides ?? []) keys.add(key)
      ready.push(m)
    }
    if (next.length === pending.length) break
    pending = next
  }
  return {
    ready,
    missing: new Map(pending.map((m) => [m.id, m.requires.filter((k) => !keys.has(k))])),
  }
}
export function compose(mods, defaults) {
  const values = new Map(Object.entries(defaults))
  const owners = new Map()
  for (const m of mods)
    for (const [k, v] of Object.entries(m.provide ?? {})) {
      if (owners.has(k)) throw Error('Two providers for ' + k)
      owners.set(k, m.manifest.id)
      values.set(k, v)
    }
  return { get: (key) => values.get(key), owner: (key) => owners.get(key) }
}

// Resources are exclusive across versions. Two mods cannot each own the
// same pointer stream by giving their APIs different version numbers.
export function validateNeeds(mod) {
  const { optional = [], exclusive = [], requires = [] } = mod
  for (const list of [optional, exclusive, requires])
    if (!Array.isArray(list) || new Set(list).size !== list.length)
      throw Error('Use unique service and resource names.')
  checkContracts(Object.keys(mod.provide ?? {}), [...requires, ...optional])
  for (const name of exclusive) {
    if (
      typeof name !== 'string' ||
      name.length > 100 ||
      !/^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+$/.test(name)
    )
      throw Error('Use a dotted resource name such as street.pointer.')
  }
  if (optional.some((key) => requires.includes(key)))
    throw Error('A service cannot be both required and optional.')
}

// Resolve a complete proposed installation set. Comparing the two graphs
// catches indirect effects, including a provider being upgraded in place.
export function changes(before, after) {
  const old = resolveMods(before),
    next = resolveMods(after)
  const had = new Set(old.ready.map((m) => m.id)),
    lost = [],
    resumed = [],
    fallbacks = [],
    warnings = []
  const available = new Set([...coreKeys, ...next.ready.flatMap((m) => m.provides ?? [])])
  const previous = new Set([...coreKeys, ...old.ready.flatMap((m) => m.provides ?? [])])
  for (const m of after) {
    if (next.missing.has(m.id)) {
      if (had.has(m.id)) lost.push({ name: m.name, missing: next.missing.get(m.id) })
      continue
    }
    if (old.missing.has(m.id)) resumed.push(m.name)
    for (const service of m.optional ?? []) {
      if (!available.has(service) && (!had.has(m.id) || previous.has(service)))
        fallbacks.push({ name: m.name, service })
    }
  }
  const owners = new Map(next.ready.flatMap((m) => (m.provides ?? []).map((k) => [k, m])))
  const affected = (m) => !had.has(m.id) || !before.includes(m)
  for (const m of next.ready) {
    const forecast = owners.get('txstreet.forecast@1')
    if (
      forecast &&
      m !== forecast &&
      (affected(m) || affected(forecast)) &&
      (m.code?.includes('rank') || m.code?.includes('estimateGas'))
    )
      warnings.push(
        forecast.name +
          ' builds its own forecast. Verify that it honors the policy from ' +
          m.name +
          '.',
      )
    const feed = owners.get('txstreet.pool@1')
    if (feed && m !== feed && m.provider && (affected(feed) || affected(m)))
      warnings.push(
        feed.name +
          ' replaces pending subscriptions. Check that it supports the source from ' +
          m.name +
          '.',
      )
  }
  return { lost, resumed, fallbacks, warnings, missing: next.missing }
}
