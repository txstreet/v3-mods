// Optional helper for trusted extensions. A declared origin is a disclosure,
// not a sandbox. Components own the AbortController for each lifetime.
export async function asset(hosts, url, signal, limit = 8 * 1024 * 1024) {
  const u = new URL(url)
  if (u.protocol !== 'https:' || u.username || u.password || !hosts.includes(u.origin))
    throw Error('Undeclared asset origin')
  const res = await fetch(u.href, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
    signal,
  })
  if (!res.ok || !res.body) throw Error('Asset unavailable')
  const stream = res.body.getReader()
  const chunks = []
  let size = 0
  while (true) {
    const { value, done } = await stream.read()
    if (done) break
    size += value.byteLength
    if (size > limit) {
      await stream.cancel()
      throw Error('Asset too large')
    }
    chunks.push(value)
  }
  return new Blob(chunks, { type: res.headers.get('Content-Type') ?? 'application/octet-stream' })
}
