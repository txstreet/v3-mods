import { traceCut, islands } from './cuts.mjs'
import type { StreetTarget, SceneFrame } from '../../src/mods/sdk'
import { clamp } from './physics.mjs'
type Point = { x: number; y: number }
export type Stroke = { a: Point; b: Point }
type Surface = ReturnType<typeof surface>
function surface(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  return {
    canvas,
    ctx,
    w,
    h,
    mask: new Uint8Array(w * h),
    image: ctx.createImageData(w, h),
    hot: [] as number[],
    x: 0,
    y: 0,
    angle: 0,
    vx: 0,
    vy: 0,
    spin: 0,
    heated: -Infinity,
    dirty: false,
  }
}
function signal(
  b: StreetTarget,
  g: CanvasRenderingContext2D,
  mirrored: boolean,
  w: number,
  h: number,
) {
  g.fillStyle = '#192736'
  g.beginPath()
  g.roundRect(0, 0, w, h, 6)
  g.fill()
  const state = b.element?.dataset.light
  for (const [i, name] of ['red', 'amber', 'green'].entries()) {
    g.fillStyle = state === name ? ['#f55c6b', '#ffcc62', '#60f0a3'][i] : '#475365'
    g.beginPath()
    g.arc(w - 9, (h * (i + 0.5)) / 3, 4, 0, 7)
    g.fill()
  }
  g.translate((w - 18) / 2, h / 2)
  g.scale(mirrored ? -1 : 1, 1)
  g.fillStyle = '#f5f7fc'
  g.font = 'bold 12px system-ui'
  g.textAlign = 'center'
  g.fillText(b.element?.querySelector('.blockNumber')?.textContent ?? '', 0, 4, w - 20)
}
function capture(b: StreetTarget, f: SceneFrame) {
  const piece = surface(Math.ceil(b.width), Math.ceil(b.height))
  const { ctx, w, h, mask } = piece
  try {
    const art = f.capture(b)
    if (art) ctx.drawImage(art, 0, 0, w, h)
    else if (b.kind === 'signal') signal(b, ctx, f.mirrored, w, h)
    else return
    piece.image = ctx.getImageData(0, 0, w, h)
  } catch {
    return
  }
  // Use the outer silhouette. Transparent interior windows stay structurally
  // attached, and small floating details such as a sign stay with the roof.
  const rgba = piece.image.data
  let last = -1
  for (let y = 0; y < h; y++) {
    let left = w,
      right = -1
    for (let x = 0; x < w; x++)
      if (rgba[4 * (y * w + x) + 3] > 45) {
        left = Math.min(left, x)
        right = x
      }
    if (right < left) continue
    mask.fill(1, y * w + left, y * w + right + 1)
    if (last >= 0 && last !== y - 1)
      for (let j = last + 1; j < y; j++) mask.fill(1, j * w + left, j * w + right + 1)
    last = y
  }
  return piece
}
function texture(p: Surface, now: number) {
  const { image, w, h, mask } = p
  const rgba = image.data
  const heat = clamp(1 - (now - p.heated) / 0.93)
  if (p.dirty) {
    p.hot = []
    for (let i = 0; i < mask.length; i++) {
      if (!mask[i]) {
        rgba[4 * i + 3] = 0
        continue
      }
      if (rgba[4 * i + 3] && mask[i] === 2) p.hot.push(i)
    }
    p.dirty = false
  }
  for (const i of p.hot) {
    rgba[i * 4] = 88 + 167 * heat
    rgba[i * 4 + 1] = 36 + 187 * heat * heat
    rgba[i * 4 + 2] = 36 + 90 * heat ** 4
  }
  p.ctx.putImageData(image, 0, 0, 0, 0, w, h)
  if (!heat) p.hot.length = 0
}
function divide(
  p: Surface,
  now: number,
  labels: Uint32Array,
  queue: Uint32Array,
  animate: boolean,
) {
  const { w, h } = p
  const groups = islands(p.mask, w, h, labels, queue)
  if (!groups.length) return []
  const big = groups.filter((group) => group.count >= 16).slice(0, 12)
  if (big.length <= 1) {
    if (!big.length) return []
    p.dirty = true
    p.heated = now
    texture(p, now)
    return [p]
  }
  const c = Math.cos(p.angle),
    s = Math.sin(p.angle)
  const centerX = big.reduce((sum, g) => sum + g.cx, 0) / big.length,
    centerY = big.reduce((sum, g) => sum + g.cy, 0) / big.length
  return big.map((part) => {
    const child = surface(part.w, part.h)
    const source = new Uint32Array(p.image.data.buffer)
    const dest = new Uint32Array(child.image.data.buffer)
    for (let y = 0; y < part.h; y++)
      for (let x = 0; x < part.w; x++) {
        const k = (part.top + y) * w + part.lo + x,
          j = y * part.w + x
        if (labels[k] !== part.id) continue
        child.mask[j] = p.mask[k]
        dest[j] = source[k]
      }
    const ox = part.lo + (part.w - w) / 2,
      oy = part.top + (part.h - h) / 2
    child.x = p.x + c * ox - s * oy
    child.y = p.y + s * ox + c * oy
    child.angle = p.angle
    const a = Math.atan2(part.cy - centerY, part.cx - centerX) + p.angle
    const power = animate ? 90 + 70 * (1 - part.count / (w * h)) : 15
    child.vx = 0.3 * p.vx + Math.cos(a) * power
    child.vy = 0.3 * p.vy + Math.sin(a) * power
    child.spin = animate ? (Math.random() - 0.5) * 1.7 : 0
    child.dirty = true
    child.heated = now
    texture(child, now)
    return child
  })
}

export function slicer() {
  let labels = new Uint32Array(0),
    queue = new Uint32Array(0)
  return (b: StreetTarget, f: SceneFrame) => {
    const original = capture(b, f)
    if (!original) return
    let parts = [original],
      severed = false
    return {
      cut(strokes: Stroke[], now: number, animate: boolean) {
        let changed = false,
          split = false
        const next: Surface[] = []
        for (const part of parts) {
          const { w, h, mask } = part
          const c = Math.cos(part.angle),
            s = Math.sin(part.angle)
          function local(q: Point) {
            const dx = q.x - b.x - part.x,
              dy = q.y - b.y - part.y
            return { x: c * dx + s * dy + w / 2, y: -s * dx + c * dy + h / 2 }
          }
          let erased = 0
          for (const line of strokes) {
            const a = local(line.a),
              z = local(line.b)
            if (
              Math.min(a.x, z.x) > w + 3 ||
              Math.max(a.x, z.x) < -3 ||
              Math.min(a.y, z.y) > h + 3 ||
              Math.max(a.y, z.y) < -3
            )
              continue
            erased += traceCut(mask, w, h, a.x, a.y, z.x, z.y, 2.15, (k: number) => {
              for (const v of [k - w, k + w, k - 1, k + 1]) if (mask[v]) mask[v] = 2
            })
          }
          if (!erased) {
            next.push(part)
            continue
          }
          if (labels.length < w * h) {
            labels = new Uint32Array(w * h)
            queue = new Uint32Array(w * h)
          }
          const result = divide(part, now, labels, queue, animate)
          changed = true
          if (result.length !== 1) split = true
          next.push(...result)
        }
        parts = next.length > 48 ? next.sort((a, z) => z.w * z.h - a.w * a.h).slice(0, 48) : next
        const first = split && !severed
        severed ||= split
        return { changed, split, first }
      },
      draw(g: CanvasRenderingContext2D, body: StreetTarget, now: number, dt: number) {
        b = body
        for (const p of parts) {
          const drag = Math.exp(-3.6 * dt)
          const distance = (1 - drag) / 3.6
          p.x += p.vx * distance
          p.y += p.vy * distance
          p.angle += p.spin * distance
          p.vx *= drag
          p.vy *= drag
          p.spin *= drag
          if (p.hot.length) texture(p, now)
          g.save()
          g.translate(body.x + p.x, body.y + p.y)
          g.rotate(p.angle)
          if (severed) {
            g.globalAlpha = 0.26
            g.drawImage(p.canvas, -p.w / 2 + 3, -p.h / 2 + 6)
            g.globalAlpha = 1
          }
          g.drawImage(p.canvas, -p.w / 2, -p.h / 2)
          g.restore()
        }
      },
    }
  }
}
export type Cut = NonNullable<ReturnType<ReturnType<typeof slicer>>>
