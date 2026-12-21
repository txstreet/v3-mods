import type { Hooks, SceneFrame } from './sdk'
import { parseEffect } from './effects.mjs'

function choose(frame: SceneFrame, kind: string) {
  const candidates = frame.targets().filter((t) => {
    if (t.kind !== kind || t.width < 8) return false
    if (kind === 'transaction' && !t.key.startsWith('tx:')) return false
    const node = t.nodes?.[0]
    if (node && (!node.renderable || node.alpha < 0.25)) return false
    const y = t.y - frame.offset
    const x = frame.origin + t.x * (frame.mirrored ? -frame.scale : frame.scale)
    return y > 42 && y < frame.height - 18 && x > 0 && x < frame.canvas.clientWidth
  })
  return candidates[Math.floor(Math.random() * candidates.length)]
}

function bolt(x: number, y: number, top: number) {
  const points = [x + Math.random() * 90 - 45, top]
  const count = Math.max(5, Math.ceil((y - top) / 24))
  for (let i = 1; i < count; i++) {
    points.push(x + (Math.random() - 0.5) * 48, top + ((y - top) * i) / count)
  }
  return [...points, x, y]
}

// The two street panes share a clock per installation. Scan only on a deadline.
// A temporarily empty pane yields to its neighbor. Don't poll an empty street every frame.
export function effectLayer(source: string): NonNullable<Hooks['layer']> {
  const { kind, interval, cues } = parseEffect(source)
  const lastEnd = Math.max(...cues.map((c) => c.start + c.duration))
  const hasBolt = cues.some((c) => c.op === 'bolt')
  const panes = new Set<symbol>()
  const checked = new Set<symbol>()
  let next = 0,
    turn: symbol | undefined
  return (_root, _chain, _prefs, graphics) => {
    const pane = Symbol()
    panes.add(pane)
    const ink = graphics()
    let hit: { id: string; time: number; x: number; y: number; path: number[] } | undefined
    let painted = false
    function clear() {
      if (painted) ink.clear()
      painted = false
    }
    return {
      update(frame) {
        const now = frame.time
        if (!next) next = now + interval
        if (now >= next) {
          const active = [...panes]
          turn ??= active[Math.floor(Math.random() * active.length)]
          if (turn === pane || now - next > 0.15) {
            const target = choose(frame, kind)
            if (target) {
              const { x, y } = target
              hit = {
                id: target.key.slice(3),
                time: now,
                x,
                y,
                path: hasBolt ? bolt(x, y, frame.offset - 16) : [],
              }
              next = now + interval
              turn = undefined
              checked.clear()
            } else {
              checked.add(pane)
              turn = active.find((p) => !checked.has(p))
              if (!turn || now - next > 0.15) {
                next = now + 0.5
                turn = undefined
                checked.clear()
              }
            }
          }
        }
        if (!hit) return
        clear()
        const { x, y, path, id } = hit
        const age = now - hit.time
        if (age >= lastEnd) {
          hit = undefined
          return
        }
        for (const { op, start, duration, color, args } of cues) {
          const t = (age - start) / duration
          if (t < 0 || t >= 1) continue
          if (op === 'hide') {
            frame.hideTransaction?.(id)
            continue
          }
          if (!frame.motion) {
            if (!painted) ink.circle(x, y, 14).stroke({ width: 2, color, alpha: 0.75 })
            painted = true
            continue
          }
          painted = true
          const alpha = 1 - t
          if (op === 'bolt') {
            ink.poly(path, false).stroke({ width: 11, color, alpha: 0.36 * alpha })
            ink.poly(path, false).stroke({ width: 5, color, alpha })
            ink.poly(path, false).stroke({ width: 2, color: 0xffffff, alpha })
            for (let i = 4; i < path.length - 3; i += 8) {
              const a = path[i],
                b = path[i + 1],
                side = i % 16 === 4 ? 1 : -1
              ink
                .moveTo(a, b)
                .lineTo(a + side * 18, b + 9)
                .lineTo(a + side * 14, b + 16)
                .lineTo(a + side * 28, b + 28)
                .stroke({ width: 1.6, color: 0xdffaff, alpha })
            }
          } else if (op === 'ring') {
            ink
              .circle(x, y, Math.min(8, args[0]) * alpha + args[0] * t)
              .stroke({ color, width: 3 * alpha + 0.1, alpha })
          } else if (op === 'burst') {
            for (let i = 0; i < args[0]; i++) {
              const a = i * 2.4,
                r = (24 + (i % 5) * 8) * t
              ink
                .circle(
                  x + Math.cos(a) * r,
                  y + Math.sin(a) * r - 42 * t + 62 * t * t,
                  2.4 * alpha + 0.1,
                )
                .fill({ color: i % 2 ? color : 0xc7faff, alpha })
            }
          } else {
            const [ax, ay, bx, by, w] = args
            const dx = x + ax * alpha + bx * t,
              dy = y + ay * alpha + by * t
            if (op === 'dot') ink.circle(dx, dy, w).fill({ color, alpha })
            else
              ink
                .moveTo(x + ax, y + ay)
                .lineTo(dx, dy)
                .stroke({ color, width: w, alpha })
          }
        }
      },
      dispose() {
        checked.delete(pane)
        panes.delete(pane)
        if (turn === pane) turn = undefined
        if (!panes.size) next = 0
        clear()
      },
    }
  }
}
