import { clamp, fromScreen } from './physics.mjs'
import type { SceneFrame } from '../../src/mods/sdk'

type Point = { x: number; y: number }
type Contact = Point & { start: number; session: number }
// Pointer capture stays with the original lane. Both panes consume the same
// screen coordinates and project the swept line into their own camera.
import type { Stroke } from './slicer'
type Sample = { n: number; session: number; x: number; y: number }
let pointer: { owner: HTMLCanvasElement; id: number; x: number; y: number } | undefined
let sequence = 0,
  serial = 0
const samples: Sample[] = []
function record(e: PointerEvent) {
  if (!pointer) return
  pointer.x = e.clientX
  pointer.y = e.clientY
  samples.push({ n: ++serial, session: sequence, x: e.clientX, y: e.clientY })
  if (samples.length > 512) samples.splice(0, 256)
}
export function startLaser(owner: HTMLCanvasElement, e: PointerEvent) {
  sequence++
  pointer = { owner, id: e.pointerId, x: e.clientX, y: e.clientY }
  record(e)
}
export function aimLaser(e: PointerEvent) {
  if (pointer?.id === e.pointerId) {
    for (const point of e.getCoalescedEvents?.() ?? []) record(point)
    record(e)
  }
}
export function cancelLaser(owner?: HTMLCanvasElement) {
  if (!owner || pointer?.owner === owner) pointer = undefined
}
export function beam() {
  let previous: Contact | undefined
  const trail: Contact[] = []
  let lastPulse = -1,
    cursor = serial
  return {
    clear() {
      previous = undefined
      trail.length = 0
      cursor = serial
    },
    step(f: SceneFrame, surface: HTMLCanvasElement, hit: (p: Point) => void, strokes: Stroke[]) {
      if (!pointer && serial === cursor) return
      const rect = surface.getBoundingClientRect()
      const project = (p: Point, session: number): Contact => ({
        ...fromScreen(p.x - rect.left, p.y - rect.top, f),
        start: f.time,
        session,
      })
      function push(next: Contact) {
        const prev = previous?.session === next.session ? previous : next
        const length = Math.hypot(next.x - prev.x, next.y - prev.y)
        if (prev !== next && length < 0.05 && f.time - lastPulse < 0.09) return
        strokes.push({ a: prev, b: next })
        const steps = Math.min(128, Math.max(1, Math.ceil(length / 8)))
        for (let i = 1; i <= steps; i++) {
          const p = {
            x: prev.x + ((next.x - prev.x) * i) / steps,
            y: prev.y + ((next.y - prev.y) * i) / steps,
          }
          const x = f.origin + p.x * f.scale * (f.mirrored ? -1 : 1)
          if (
            x >= 0 &&
            x < rect.width &&
            p.y >= f.offset &&
            p.y <= f.offset + rect.height / f.scale
          )
            hit(p)
        }
        lastPulse = f.time
        previous = next
        trail.push(next)
        if (trail.length > 192) trail.shift()
      }
      if (cursor < serial) for (const p of samples) if (p.n > cursor) push(project(p, p.session))
      cursor = serial
      if (!pointer) return
      const next = project(pointer, sequence)
      push(next)
      return next
    },
    draw(g: CanvasRenderingContext2D, f: SceneFrame, tip: Point | undefined, animate: boolean) {
      while (trail.length && f.time - trail[0].start > 0.95) trail.shift()
      g.save()
      g.lineCap = 'round'
      const stroke = (a: Point, b: Point, w: number, color: string) => {
        g.lineWidth = w
        g.strokeStyle = color
        g.beginPath()
        g.moveTo(a.x, a.y)
        g.lineTo(b.x, b.y)
        g.stroke()
      }
      if (animate)
        for (let i = 1; i < trail.length; i++) {
          const a = trail[i - 1],
            b = trail[i]
          if (a.session !== b.session) continue
          g.globalAlpha = clamp(1 - (f.time - b.start) / 0.95)
          stroke(a, b, 4, '#4519348a')
          g.globalAlpha = clamp(1 - (f.time - b.start) / 0.24)
          stroke(a, b, 10, '#ff2f7d66')
          stroke(a, b, 3, '#ffd7af')
        }
      g.globalAlpha = 1
      if (tip) {
        const start = fromScreen(innerWidth * 0.5 - f.canvas.getBoundingClientRect().left, 0, f)
        const pulse = animate ? Math.sin(f.time * 26) * 1.2 : 0
        stroke(start, tip, 24 + pulse, '#ff32751a')
        stroke(start, tip, 12 + pulse, '#ff255758')
        stroke(start, tip, 6, '#ff406c')
        stroke(start, tip, 2.5, '#fffce1')
        for (let i = 0; i < 8; i++) {
          const angle = (i * Math.PI) / 4 + (animate ? f.time * 2 : 0)
          const r = (i % 2 ? 11 : 21) + pulse
          stroke(
            tip,
            { x: tip.x + r * Math.cos(angle), y: tip.y + r * Math.sin(angle) },
            2,
            '#ffce84',
          )
        }
        g.beginPath()
        g.arc(tip.x, tip.y, 7 + pulse, 0, Math.PI * 2)
        g.fillStyle = '#fffae8'
        g.fill()
      }
      g.restore()
    },
  }
}
