export const clamp = (v, hi = 1) => Math.min(hi, Math.max(0, v))
export function fromScreen(x, y, frame) {
  return {
    x: (x - frame.origin) / (frame.mirrored ? -frame.scale : frame.scale),
    y: y / frame.scale + frame.offset,
  }
}
export function distance(hit, body) {
  const x = Math.max(0, Math.abs(body.x - hit.x) - body.width * 0.5)
  const y = Math.max(0, Math.abs(body.y - hit.y) - body.height * 0.5)
  return Math.hypot(x, y)
}
export function strength(duration, chain) {
  return (chain ? 65 : 76) + clamp(duration / 0.78) * 76
}
// Motion is split into a ground-plane trajectory and vertical height. Short
// bounded steps keep contact and bounce stable at 15, 30 and 60 FPS.
export function move(p, seconds) {
  let remaining = Math.min(0.12, seconds)
  while (remaining > 0) {
    const dt = Math.min(1 / 90, remaining)
    remaining -= dt
    p.x += p.vx * dt
    p.y += p.vy * dt
    p.z += p.vz * dt - 285 * dt * dt
    p.vz -= 570 * dt
    p.angle += p.spin * dt
    if (p.z < 0) {
      p.z = 0
      p.vz = p.vz < -48 ? -p.vz * 0.34 : 0
      const damp = p.vz ? 0.62 : Math.exp(-14 * dt)
      p.vx *= damp
      p.vy *= damp
      p.spin *= damp
    }
  }
}
// Intersect each cell with the half-planes nearest its seed. Shared cuts
// partition the whole painted surface without unrelated, overlapping chips.
export function fracture(width, height, columns, rows, random = Math.random) {
  const seeds = Array.from({ length: columns * rows }, (_, i) => ({
    x: width * (((i % columns) + 0.15 + random() * 0.7) / columns - 0.5),
    y: height * ((Math.floor(i / columns) + 0.15 + random() * 0.7) / rows - 0.5),
  }))
  return seeds.map((a) => {
    const w = width / 2,
      h = height / 2
    let points = [
      { x: -w, y: -h },
      { x: w, y: -h },
      { x: w, y: h },
      { x: -w, y: h },
    ]
    for (const b of seeds) {
      if (a === b) continue
      const dx = b.x - a.x,
        dy = b.y - a.y
      const center = ((a.x + b.x) * dx + (a.y + b.y) * dy) * 0.5
      const signed = (p) => p.x * dx + p.y * dy - center
      const next = []
      let from = points[points.length - 1],
        u = signed(from)
      for (const to of points) {
        const v = signed(to)
        if (u > 0 !== v > 0) {
          const t = u / (u - v)
          next.push({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t })
        }
        if (v <= 0) next.push(to)
        from = to
        u = v
      }
      points = next
    }
    return { ...a, points }
  })
}

export function kick(origin, point, weight = 1, random = Math.random) {
  const x = point.x - origin.x,
    y = point.y - origin.y
  const distance = Math.hypot(x, y)
  const a = (distance < 5 ? random() * Math.PI * 2 : Math.atan2(y, x)) + (random() - 0.5) * 0.65
  const force =
    (0.54 + origin.radius / 160) / (1 + distance / (origin.radius * 1.6)) / Math.sqrt(weight)
  const lateral = force * (115 + random() * 120)
  return {
    x: point.x,
    y: point.y,
    z: 0,
    vx: Math.cos(a) * lateral,
    vy: Math.sin(a) * lateral * 0.74,
    vz: Math.min(380, (160 + random() * 125) * force),
    spin: (random() - 0.5) * 13,
    angle: 0,
  }
}

// x/y are a point on the pavement. Height only affects the projected sprite.
// Aim once at launch so scrolling, resizing and zooming never move a landing.
const gravity = 1160
export function launch(p, laser, random = Math.random) {
  const a = Math.atan2(p.vy, p.vx) + (random() - 0.5) * 1.15
  const speed = (laser ? 1050 : 450) * (0.74 + random() * 0.52)
  p.vx = speed * Math.cos(a)
  p.vy = speed * Math.sin(a) * 0.4
  p.vz = (laser ? 680 : 475) + 115 * random() + Math.min(55, Math.max(0, p.vz) * 0.17)
  p.spin = (p.vx < 0 ? -1 : 1) * (4 + random() * 6)
  p.reach = 0.22 + random() * 0.78
  return p
}

// Compress the initial throw toward a point inside the street. Leave some
// distance for skidding and avoid a line of bodies settling at the same pixel.
function aim(speed, pos, lo, hi, travel, reach) {
  if (hi <= lo) return 0
  if ((pos < lo && speed > 0) || (pos > hi && speed < 0)) return speed
  const space = (speed < 0 ? pos - lo : hi - pos) * reach
  if (space < 1) return 0
  return (space * Math.tanh((speed * travel) / space)) / travel
}

export function fall(p, dt, bounds, radius) {
  if (p.reach) {
    const airtime = (p.vz + Math.sqrt(p.vz * p.vz + 2 * gravity * p.z)) / gravity
    const range = 1 - Math.exp(-airtime) + 0.1
    p.vx = aim(p.vx, p.x, bounds.left + radius, bounds.right - radius, range, p.reach)
    p.vy = aim(p.vy, p.y, bounds.top + radius, bounds.bottom - radius, range, p.reach)
    p.reach = 0
  }
  let impact = 0
  while (dt > 0) {
    if (p.z === 0 && p.vz === 0) {
      if (!p.vx && !p.vy && !p.spin) break
      const drag = Math.exp(-12 * dt)
      p.x += (p.vx * (1 - drag)) / 12
      p.y += (p.vy * (1 - drag)) / 12
      p.angle += (p.spin * (1 - drag)) / 12
      p.vx *= drag
      p.vy *= drag
      p.spin *= drag
      if (Math.abs(p.vx) + Math.abs(p.vy) + Math.abs(p.spin) < 0.2) p.vx = p.vy = p.spin = 0
      break
    }
    // Resolve the exact impact instant, then integrate the remaining time.
    // Both height and tangential speed lose energy on each ground contact.
    const z = p.z + dt * (p.vz - (gravity * dt) / 2)
    const contact = z <= 0
    const step = contact
      ? Math.min(dt, (p.vz + Math.sqrt(p.vz * p.vz + 2 * gravity * p.z)) / gravity)
      : dt
    const drag = Math.exp(-step)
    p.x += p.vx * (1 - drag)
    p.y += p.vy * (1 - drag)
    p.vx *= drag
    p.vy *= drag
    p.angle += p.spin * step
    p.vz -= gravity * step
    p.z = contact ? 0 : z
    dt -= step
    if (contact) {
      impact = Math.max(impact, -p.vz)
      p.vz = p.vz < -110 ? -p.vz * 0.24 : 0
      p.vx *= 0.44
      p.vy *= 0.44
      p.spin *= 0.36
    }
  }
  return impact
}
