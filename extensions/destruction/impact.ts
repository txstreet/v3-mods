import type { SceneFrame, StreetTarget } from '../../src/mods/sdk'
import { drawPassenger, paintPassenger } from '../../src/passengerV3.mjs'
import { sky, type Sky } from './sky'
import { clamp, fracture, kick, move, fall, launch } from './physics.mjs'

type Blast = { x: number; y: number; radius: number; laser?: boolean }
type Beam = { x: number; y: number }
type Body = ReturnType<typeof kick>
type Fragment = Body & {
  start: number
  paper: HTMLCanvasElement
  face: Path2D
  width: number
  height: number
  dx: number
  dy: number
  pitch: number
  end: number
  key: string
}
type Flier = Body & {
  last: number
  landed: number
  start: number
  image: HTMLCanvasElement
  size: number
  key: string
}
export const flightTime = 6.2
const smooth = (v: number) => v * v * (3 - 2 * v)

// Cabin IDs are independent of the debris budget. A dense block can contain
// thousands of transactions. Keep their flight data in one batch and composite
// the miniature cast into one bitmap. No per-seat scene nodes or GPU readbacks.
function scatter(
  target: StreetTarget,
  blast: Blast,
  start: number,
  skip: Set<string>,
  matrix: boolean,
) {
  const roster = target.occupants!
  const d = roster.length > 1600 ? 7 : roster.length > 350 ? 10 : 16
  const particles: (Body & { id: string; offset: number; delay: number; last: number })[] = []
  const atlas = new Uint8ClampedArray(roster.length * d * d * 4)
  const colors = new Uint32Array(atlas.buffer)
  let painted = 0
  for (const entry of roster) {
    const id = typeof entry === 'string' ? entry : entry.id
    if (skip.has('tx:' + id)) continue
    const seat = target.seat?.(id)
    const point = {
      x: target.x + (seat?.x ?? (Math.random() - 0.5) * 76),
      y: target.y - target.height / 2 + (seat?.y ?? target.height * (0.17 + 0.66 * Math.random())),
    }
    // The side panels open outward along the length of the vehicle.
    const body = kick(
      { ...blast, x: target.x, y: point.y + (blast.y - point.y) * 0.28 },
      point,
      1.2,
    )
    body.vx = clamp(Math.abs(body.vx) + 30, 244) * (point.x < target.x ? -1 : 1)
    particles.push({
      ...launch(body, blast.laser),
      last: start,
      id,
      offset: particles.length * d * d,
      delay: Math.min(0.24, Math.abs(point.y - blast.y) * 0.0015),
    })
  }
  if (!particles.length) return
  return {
    key: target.key,
    end: start + flightTime,
    draw({ words, width, height, scale, bounds }: Sky, now: number, dt: number, beam?: Beam) {
      const age = now - start
      // Spread first-time costume painting over several frames on slower devices.
      const deadline = performance.now() + 2
      while (painted < particles.length) {
        const p = particles[painted++]
        drawPassenger(atlas, p.id, 0, matrix, d, 0, p.offset / d, d)
        if (!(painted % 48) && performance.now() > deadline) break
      }
      const fade = clamp((flightTime - age) / 0.94)
      const radius = (d * 0.5 + 1) / scale
      let i = 0
      for (const p of particles) {
        const ready = i++ < painted
        if (p.delay < age) fall(p, Math.min(dt, age - p.delay), bounds, radius)
        if (
          beam &&
          now - p.last > 0.2 &&
          (beam.x - p.x) ** 2 + (beam.y - (p.y - p.z)) ** 2 < 1700
        ) {
          p.vx = p.x - beam.x
          p.vy = p.y - p.z - beam.y
          launch(p, true)
          p.last = now
        }
        if (fade < 1 && ((i * 79) % 101) / 101 >= fade) continue
        const x = Math.round((p.x - bounds.left) * scale - d * 0.5),
          y = Math.round((p.y - p.z - bounds.top) * scale - d * 0.5)
        // Ground contact for a whole cabin stays in the existing bitmap.
        const foot = Math.round((p.y - bounds.top) * scale + d * 0.4)
        if (x >= 0 && x + d < width && foot >= 0 && foot < height) {
          const base = foot * width + x + (d >> 1)
          const half = Math.max(1, Math.round(d * (0.32 - 0.17 * clamp(p.z / 170))))
          const shade = p.z > 75 ? 0x30251d1a : 0x58251d1a
          for (let k = base - half; k <= base + half; k++) if (!words[k]) words[k] = shade
        }
        if (x < 0 || x + d >= width || y < 0 || y + d >= height) continue
        if (!ready) {
          // A tile unfolds into its transaction's own character as it lifts off.
          const k = y * width + x
          words[k] = words[k + 1] = words[k + width] = words[k + width + 1] = 0xff90cefc
          continue
        }
        for (let r = 0; r < d; r++) {
          const pos = (y + r) * width + x
          const image = p.offset + r * d
          for (let c = 0; c < d; c++) {
            const color = colors[image + c]
            if (color) words[pos + c] = color
          }
        }
      }
    },
  }
}
type Cloud = NonNullable<ReturnType<typeof scatter>>
export function impacts() {
  const air = sky()
  const fragments: Fragment[] = [],
    clouds: Cloud[] = [],
    fliers: Flier[] = []
  function smash(target: StreetTarget, blast: Blast, frame: SceneFrame, walking: Set<string>) {
    const { time: now } = frame
    if (target.kind === 'transaction') {
      const image = document.createElement('canvas')
      image.width = image.height = 64
      paintPassenger(image.getContext('2d')!, target.key.slice(3), 0, frame.matrix)
      const body = kick(blast, target, 0.78)
      body.vz = Math.min(290, body.vz + 45)
      body.vx *= 0.83
      fliers.push({
        ...launch(body, blast.laser),
        last: now,
        landed: -1,
        start: now,
        key: target.key,
        size: Math.max(18, target.width),
        image,
      })
      return
    }
    if (target.occupants?.length) {
      const cloud = scatter(target, blast, now, walking, frame.matrix)
      if (cloud) clouds.push(cloud)
    }
    if (blast.laser || !target.nodes?.length) return
    let paper
    try {
      paper = frame.capture(target)
    } catch {
      return
    }
    if (!paper?.width || !paper.height) return
    const vehicle = target.kind === 'block'
    const w = target.width,
      h = target.height
    const material = frame.damage?.[target.kind]?.material
    const mass =
      material === 'glass'
        ? 0.5
        : material === 'wood'
          ? 0.83
          : vehicle || material === 'metal'
            ? 1.5
            : 1.1
    const cells = fracture(w, h, vehicle ? 3 : 4, vehicle ? 8 : 3)
    for (const cell of cells) {
      const center = { x: target.x + cell.x, y: target.y + cell.y }
      const face = new Path2D()
      for (const point of cell.points) face.lineTo(point.x - cell.x, point.y - cell.y)
      face.closePath()
      // Each section starts at its own position. A short propagation delay
      // carries the tear from the impact to the far side of the object.
      const delay = Math.min(0.22, Math.hypot(center.x - blast.x, center.y - blast.y) / 950)
      const body = kick(blast, center, mass)
      fragments.push({
        ...body,
        key: target.key,
        paper,
        face,
        dx: -w / 2 - cell.x,
        dy: -h / 2 - cell.y,
        width: w,
        height: h,
        start: now + delay,
        end: now + 2.4 + Math.random() * 0.65,
        pitch: Math.random() * 5 + 3,
      })
    }
    if (fragments.length > 400) fragments.splice(0, fragments.length - 400)
  }
  return {
    smash,
    clear() {
      air.clear()
      fragments.length = clouds.length = fliers.length = 0
    },
    get active() {
      return !!(fragments.length || clouds.length || fliers.length)
    },
    draw(
      g: CanvasRenderingContext2D,
      now: number,
      dt: number,
      targets: Map<string, StreetTarget>,
      damaged: Map<string, { until: number }>,
      frame: SceneFrame,
      beam?: Beam,
    ) {
      for (let i = fragments.length - 1; i >= 0; i--) {
        const p = fragments[i]
        if (p.end < now || !damaged.has(p.key)) {
          fragments.splice(i, 1)
          continue
        }
        const age = now - p.start
        if (age > 0) move(p, Math.min(dt, age))
        const depth = clamp(p.z / 100)
        g.save()
        g.globalAlpha = clamp((p.end - now) * 1.65)
        g.translate(p.x, p.y)
        g.save()
        g.scale(0.94, 0.38)
        g.rotate(p.angle)
        g.fillStyle = '#1f192850'
        g.fill(p.face)
        g.restore()
        g.translate(0, -p.z)
        g.rotate(p.angle)
        g.scale(
          1 + depth * 0.17,
          Math.max(
            0.16,
            Math.abs(Math.cos(p.pitch * Math.max(0, age) * clamp((age + 0.3) * 0.75))) * depth +
              1 -
              depth,
          ),
        )
        g.strokeStyle = '#2d26324d'
        g.lineWidth = 1.6
        g.stroke(p.face)
        g.clip(p.face)
        g.drawImage(p.paper, p.dx, p.dy, p.width, p.height)
        g.strokeStyle = '#ffefbf96'
        g.lineWidth = 2.2
        g.stroke(p.face)
        g.restore()
      }
      if (!clouds.length && !fliers.length) {
        air.clear()
        return
      }
      const view = air.begin(frame, clouds.length > 0)
      g = view.g
      const hadClouds = clouds.length > 0
      for (let i = clouds.length - 1; i >= 0; i--) {
        if (clouds[i].end <= now || !damaged.has(clouds[i].key)) clouds.splice(i, 1)
        else clouds[i].draw(view, now, dt, beam)
      }
      if (hadClouds) view.flush()
      for (let i = fliers.length - 1; i >= 0; i--) {
        const p = fliers[i]
        const damage = damaged.get(p.key)
        if (!damage || damage.until <= now) {
          fliers.splice(i, 1)
          continue
        }
        if (beam && now - p.last > 0.18 && Math.hypot(beam.x - p.x, beam.y - (p.y - p.z)) < 48) {
          p.vx = p.x - beam.x
          p.vy = p.y - p.z - beam.y
          p.landed = -1
          launch(p, true)
          p.last = now
          damage.until = now + flightTime
        }
        const impact = fall(p, Math.min(now - p.start, dt), view.bounds, p.size * 0.61)
        if (impact > 350) p.landed = now
        const dest = targets.get(p.key)
        const recover = smooth(clamp(1 - (damage.until - now) / 0.72))
        const nearby = dest && Math.hypot(dest.x - p.x, dest.y - p.y) < p.size * 3
        const join = nearby ? recover : 0
        const x = p.x + ((dest?.x ?? 0) - p.x) * join
        const y = p.y + ((dest?.y ?? 0) - p.y) * join
        const lift = p.z * (1 - recover)
        const high = clamp(lift / 180)
        const size = p.size * (1 + high * 0.16) * (1 - join) + (dest?.width ?? 0) * join
        const contact = p.landed < 0 ? 0 : clamp(1 - (now - p.landed) / 0.18)
        const foot = y + size * 0.4
        g.save()
        if (!nearby) g.globalAlpha = 1 - recover
        g.fillStyle = high > 0.45 ? '#19223824' : '#19223847'
        g.beginPath()
        g.ellipse(
          x,
          foot,
          size * (0.39 - high * 0.18),
          size * (0.105 - high * 0.04),
          0,
          0,
          2 * Math.PI,
        )
        g.fill()
        if (contact > 0) {
          g.strokeStyle = 'rgba(242,221,190,' + contact * 0.68 + ')'
          g.lineWidth = 1.5 * contact
          g.beginPath()
          g.ellipse(
            x,
            foot,
            size * (1 - contact * 0.68),
            size * (0.22 - contact * 0.13),
            0,
            0,
            2 * Math.PI,
          )
          g.stroke()
        }
        const squash = contact * contact
        g.translate(x, y - lift + size * 0.09 * squash)
        if (lift > 3 && Math.abs(p.vx) + Math.abs(p.vy - p.vz) > 620) {
          g.strokeStyle = '#fff7da88'
          g.lineWidth = 1.6
          g.beginPath()
          for (const off of [-0.18, 0, 0.18]) {
            g.moveTo(0, size * off)
            g.lineTo(-p.vx * 0.041, size * off - (p.vy - p.vz) * 0.041)
          }
          g.stroke()
        }
        g.scale(1 + 0.17 * squash, 1 - 0.22 * squash)
        const stand =
          p.landed < 0 ? recover : Math.max(recover, smooth(clamp((now - p.landed - 0.7) / 0.36)))
        const turns = Math.round(p.angle / (2 * Math.PI))
        g.rotate(p.angle * (1 - stand) + turns * 2 * Math.PI * stand)
        g.drawImage(p.image, -size / 2, -size / 2, size, size)
        g.restore()
      }
      if (!clouds.length && !fliers.length) air.clear()
    },
  }
}
