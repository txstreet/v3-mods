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

// Airborne sprites use screen-plane collisions. Reflect the remaining travel
// at contact so low frame rates don't let them tunnel through a side wall.
export function ricochet(p, dt, bounds, radius) {
  const x0 = bounds.left + radius,
    x1 = bounds.right - radius
  const y0 = bounds.top + radius,
    y1 = bounds.bottom - radius
  if (x0 >= x1 || y0 >= y1) return false
  let bounced = false
  let left = Math.min(dt, 0.12)
  while (left > 0) {
    const step = Math.min(left, 1 / 60)
    left -= step
    p.x += p.vx * step
    p.y += p.vy * step + 195 * step * step
    p.vy += 390 * step
    p.angle += p.spin * step
    if (p.x < x0 || p.x > x1) {
      const sign = p.x < x0 ? 1 : -1
      p.x = Math.max(x0, Math.min(x1, 2 * (sign > 0 ? x0 : x1) - p.x))
      p.vx = sign * Math.abs(p.vx) * 0.89
      p.spin *= -0.92
      bounced = true
    }
    if (p.y < y0 || p.y > y1) {
      const sign = p.y < y0 ? 1 : -1
      p.y = Math.max(y0, Math.min(y1, 2 * (sign > 0 ? y0 : y1) - p.y))
      p.vy = sign * Math.abs(p.vy) * 0.86
      p.spin *= -0.88
      bounced = true
    }
  }
  return bounced
}
export function launch(p, laser, random = Math.random) {
  const a = Math.atan2(p.vy - p.vz * 0.45, p.vx) + (random() - 0.5) * 1.25
  const speed = (laser ? 1100 : 465) * (0.74 + random() * 0.58)
  p.vx = speed * Math.cos(a)
  p.vy = speed * Math.sin(a)
  p.spin = (p.vx < 0 ? -1 : 1) * (4 + random() * 6)
  return p
}
