import { slicer, type Stroke, type Cut } from './slicer'
import { beam, startLaser, aimLaser, cancelLaser } from './laser'
import { audio } from './audio'
import { get } from 'svelte/store'
import { action, armed, reset, score } from './state'
import { clamp, distance, fromScreen, strength, move } from './physics.mjs'
import type { Hooks, SceneFrame, StreetTarget } from '../../src/mods/sdk'
import { impacts, flightTime } from './impact'

type Point = { x: number; y: number }
type Blast = Point & {
  radius: number
  start: number
  depth: number
  repair: boolean
  laser?: boolean
}
type Damage = { cut?: Cut; body: StreetTarget; until: number; hit: number }
type Particle = Point & {
  z: number
  vx: number
  vy: number
  vz: number
  spin: number
  angle: number
  color: string
  size: number
  start: number
  duration: number
  type: 'stone' | 'spark' | 'timber' | 'glass' | 'smoke' | 'wheel'
}
const palette = ['#fed263', '#ff8b39', '#ea542e', '#a5d5da', '#824d36', '#455564', '#ba8f61']
const tau = Math.PI * 2
function mask(body: StreetTarget, on: boolean) {
  for (const node of body.nodes ?? []) if (!node.destroyed) node.renderable = !on
  if (body.element) body.element.style.visibility = on ? 'hidden' : ''
}
export const destruction: NonNullable<Hooks['layer']> = (_root, _chain, prefs) => {
  // Each pane owns one non-interactive effects pass and shares the street clock.
  let canvas: HTMLCanvasElement | undefined, g: CanvasRenderingContext2D, frame: SceneFrame
  let now = 0,
    previous = 0,
    shaking = 0,
    press: (Point & { time: number; id: number }) | undefined,
    aim: Point | undefined
  const ray = beam()
  const slice = slicer()
  let tip: Point | undefined
  let lastSpark = -Infinity
  const sound = audio()
  const pieces = impacts()
  const damaged = new Map<string, Damage>()
  const events: Blast[] = [],
    waves: Blast[] = [],
    pits: Blast[] = [],
    particles: Particle[] = []
  const rebuild = prefs.rebuild === 'Manual' ? Infinity : parseInt(String(prefs.rebuild))
  const lighter = matchMedia('(prefers-reduced-motion: reduce)').matches
  let animate = true
  function clear() {
    for (const { body } of damaged.values()) mask(body, false)
    damaged.clear()
    pieces.clear()
    if (canvas) cancelLaser(canvas)
    ray.clear()
    tip = undefined
    events.length = waves.length = pits.length = particles.length = 0
    if (frame) frame.canvas.style.translate = ''
    shaking = 0
    aim = press = undefined
    if (canvas) {
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.clearRect(0, 0, canvas.width, canvas.height)
    }
  }
  function cancelPress() {
    if (canvas) cancelLaser(canvas)
    press = aim = undefined
  }
  function close() {
    window.removeEventListener('blur', cancelPress)
    clear()
    sound.dispose()
    canvas?.remove()
    canvas = undefined
  }
  const unsubscribe = reset.subscribe(clear)
  let enabled = false
  const subscribe = armed.subscribe((on) => {
    enabled = on
    if (!on) close()
  })
  function screen(e: PointerEvent) {
    const r = canvas!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  function attach() {
    canvas = document.createElement('canvas')
    canvas.className = 'destructionSurface'
    canvas.setAttribute('aria-label', 'Destruction mode · tap to blast')
    canvas.style.cssText =
      'position:absolute;inset:0;width:100%;height:100%;z-index:4;cursor:crosshair;touch-action:none'
    frame.canvas.parentElement!.appendChild(canvas)
    g = canvas.getContext('2d')!
    window.addEventListener('blur', cancelPress)
    canvas.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0) return
      if (prefs.audio)
        try {
          sound.unlock()
        } catch {}
      canvas?.setPointerCapture(e.pointerId)
      aim = screen(e)
      if (get(action) === 'Laser') startLaser(canvas!, e)
      press = { ...aim, time: performance.now(), id: e.pointerId }
    }
    canvas.onpointermove = (e) => {
      if (e.isPrimary) {
        aim = screen(e)
        aimLaser(e)
      }
    }
    canvas.onpointerleave = () => {
      if (!press) aim = undefined
    }
    canvas.onpointercancel = cancelPress
    canvas.onlostpointercapture = () => {
      if (press) cancelPress()
    }
    canvas.onpointerup = (e) => {
      if (press?.id !== e.pointerId) return
      const p = screen(e)
      const mode = get(action)
      if (mode === 'Laser') aimLaser(e)
      cancelLaser(canvas)
      if (mode === 'Laser') {
        press = aim = undefined
        return
      }
      if (events.length < 14)
        events.push({
          ...fromScreen(p.x, p.y, frame),
          radius: strength((performance.now() - press.time) / 1000, mode === 'Chain'),
          start: now,
          depth: mode === 'Chain' ? 2 : 0,
          repair: mode === 'Repair',
        })
      press = undefined
      if (e.pointerType === 'touch') aim = undefined
    }
    canvas.onwheel = (e) => {
      e.preventDefault()
      frame.canvas.dispatchEvent(
        new WheelEvent('wheel', { deltaY: e.deltaY, deltaMode: e.deltaMode, cancelable: true }),
      )
    }
  }
  function debris(
    point: Point,
    type: Particle['type'],
    color: string,
    size: number,
    force: number,
  ) {
    if (!animate || particles.length >= 360) return
    const a = Math.random() * tau,
      s = force * (0.3 + Math.random() * 0.85)
    const smoke = type === 'smoke'
    particles.push({
      x: point.x,
      y: point.y,
      z: 0,
      start: now,
      type,
      color,
      size,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s * 0.67,
      vz: smoke ? 35 : 75 + Math.random() * 152,
      duration:
        type === 'spark'
          ? 0.4 + Math.random() * 0.35
          : smoke
            ? 1.1 + Math.random() * 0.6
            : 1.6 + Math.random() * 0.7,
      spin: (Math.random() - 0.5) * 14,
      angle: Math.random() * tau,
    })
  }
  function shatter(b: StreetTarget, hit: Blast, walking: Set<string>) {
    if (!animate) return
    pieces.smash(b, hit, frame, walking)
    if (b.kind === 'transaction' || hit.laser) return
    const art = frame.damage?.[b.kind]
    const material =
      art?.material ?? (b.kind === 'shop' ? 'wood' : b.kind === 'block' ? 'metal' : 'stone')
    for (let i = 0; i < (b.kind === 'block' ? 32 : 18); i++) {
      const point = {
        x: b.x + (Math.random() - 0.5) * b.width,
        y: b.y + (Math.random() - 0.5) * b.height,
      }
      const type =
        material === 'metal' && i < 3
          ? 'wheel'
          : material === 'glass' || i % 4 === 0
            ? 'glass'
            : material === 'wood' && i % 3 === 0
              ? 'timber'
              : 'stone'
      debris(
        point,
        type,
        art?.chips?.length
          ? art.chips[i % art.chips.length]
          : type === 'glass'
            ? '#b3e5ef'
            : type === 'timber'
              ? '#965b39'
              : i % 2
                ? b.color
                : palette[4 + (i % 3)],
        4 + Math.random() * 8,
        125,
      )
    }
  }
  function cutSurfaces(strokes: Stroke[], targets: StreetTarget[]) {
    const walking = new Set(targets.filter((b) => b.kind === 'transaction').map((b) => b.key))
    for (const b of targets) {
      if (b.kind === 'transaction') continue
      const old = damaged.get(b.key)
      if (old && !old.cut) continue
      if (
        !old &&
        !strokes.some(
          ({ a, b: end }) =>
            Math.min(a.x, end.x) <= b.x + b.width / 2 + 3 &&
            Math.max(a.x, end.x) >= b.x - b.width / 2 - 3 &&
            Math.min(a.y, end.y) <= b.y + b.height / 2 + 3 &&
            Math.max(a.y, end.y) >= b.y - b.height / 2 - 3,
        )
      )
        continue
      const cut = old?.cut ?? slice(b, frame)
      if (!cut) continue
      const result = cut.cut(strokes, now, animate)
      if (!result.changed) continue
      damaged.set(b.key, { body: b, cut, hit: now, until: now + rebuild })
      mask(b, true)
      if (result.split) {
        score(1)
        if (prefs.shake && animate) shaking = now + 0.13
        if (prefs.audio)
          try {
            sound.play(false, 0.45)
          } catch {}
        if (result.first && b.occupants?.length)
          shatter(
            b,
            { x: b.x, y: b.y, radius: 66, laser: true, depth: 0, start: now, repair: false },
            walking,
          )
      }
    }
  }
  function detonate(hit: Blast, targets: StreetTarget[]) {
    if (prefs.audio && !hit.laser)
      try {
        sound.play(hit.repair, hit.radius / 152)
      } catch {}
    if (hit.repair) {
      for (const [id, d] of damaged)
        if (distance(hit, d.body) < hit.radius) d.until = Math.min(d.until, now + 0.35)
      for (let i = pits.length - 1; i >= 0; i--)
        if (Math.hypot(hit.x - pits[i].x, hit.y - pits[i].y) < hit.radius * 1.3) pits.splice(i, 1)
      waves.push(hit)
      return
    }
    if (!hit.laser) {
      if (animate && prefs.shake) shaking = now + 0.23
      pits.push(hit)
      if (pits.length > 22) pits.shift()
      waves.push(hit)
    }
    let count = 0,
      chained = 0
    let walking: Set<string> | undefined
    for (const b of targets) {
      if (hit.laser && b.kind !== 'transaction') continue
      if (distance(hit, b) > hit.radius * 0.85) continue
      const existing = damaged.get(b.key)
      if (existing) {
        if (!hit.laser && existing.cut) {
          existing.cut = undefined
          existing.until = now + rebuild
          mask(b, false)
        } else continue
      }
      if (damaged.size >= 640) {
        const old = damaged.keys().next().value!
        mask(damaged.get(old)!.body, false)
        damaged.delete(old)
      }
      damaged.set(b.key, {
        body: b,
        hit: now,
        until: now + (b.kind === 'transaction' ? flightTime : rebuild),
      })
      if (!walking)
        walking = new Set(targets.filter((b) => b.kind === 'transaction').map((b) => b.key))
      shatter(b, hit, walking)
      mask(b, true)
      count++
    }
    if (hit.depth && events.length < 10) {
      for (const b of targets
        .filter(
          (b) =>
            b.kind !== 'transaction' && !damaged.has(b.key) && distance(hit, b) < hit.radius * 2.6,
        )
        .sort((a, b) => distance(hit, a) - distance(hit, b))) {
        if (events.some((e) => Math.hypot(e.x - b.x, e.y - b.y) < 65)) continue
        events.push({
          x: b.x,
          y: b.y,
          radius: 74,
          start: now + 0.19 + chained * 0.13,
          depth: hit.depth - 1,
          repair: false,
        })
        if (++chained >= 2) break
      }
    }
    score(count)
    if (hit.laser) {
      if (count && prefs.shake && animate) shaking = now + 0.1
      if (count && prefs.audio)
        try {
          sound.play(false, 0.2)
        } catch {}
      if (count || now - lastSpark > 0.04) {
        lastSpark = now
        for (let i = 0; i < (count ? 12 : 4); i++)
          debris(hit, 'spark', i % 2 ? '#ffdc75' : '#ff507c', 4, 245)
        if (prefs.smoke) debris(hit, 'smoke', '#553342', 6, 35)
      }
      return
    }
    for (let i = 0; i < 25; i++) debris(hit, 'spark', palette[i % 3], 2 + Math.random() * 3, 240)
    if (prefs.smoke)
      for (let i = 0; i < 12; i++)
        debris(hit, 'smoke', i % 2 ? '#594d50' : '#3d4451', 8 + Math.random() * 12, 52)
  }
  function oval(x: number, y: number, w: number, h: number, fill: string) {
    g.beginPath()
    g.ellipse(x, y, w, h, 0, 0, tau)
    g.fillStyle = fill
    g.fill()
  }
  function ring(x: number, y: number, r: number, color: string, width: number) {
    g.beginPath()
    g.arc(x, y, r, 0, tau)
    g.strokeStyle = color
    g.lineWidth = width
    g.stroke()
  }
  function star(x: number, y: number, r: number, fill: string) {
    g.beginPath()
    for (let i = 0; i < 26; i++) {
      const a = (i * tau) / 26,
        s = i % 2 ? 0.56 : 1 - 0.25 * Math.cos(i * 13)
      g.lineTo(x + Math.cos(a) * s * r, y + Math.sin(a) * s * r)
    }
    g.closePath()
    g.fillStyle = fill
    g.fill()
  }
  function drawDamage(d: Damage) {
    const b = d.body
    if (b.kind === 'transaction') return
    const { x, y, width: w, height: h } = b
    const progress = clamp(1 - (d.until - now) / 0.55)
    g.globalAlpha = 1 - progress
    oval(x, y + h * 0.23, w * 0.51, h * 0.21, '#24303793')
    const custom = frame.damage?.[b.kind]?.wreck
    let drawn = false
    if (custom) {
      g.save()
      g.translate(x, y)
      try {
        custom(g, w, h)
        drawn = true
      } catch {
        /* Fall back to the host material. */
      } finally {
        g.restore()
      }
    }
    if (!drawn) {
      if (b.kind === 'shop') {
        // Broken uprights, masonry and two leaning timbers in the foundation.
        g.save()
        g.translate(x, y + h * 0.16)
        for (const s of [-1, 1]) {
          g.save()
          g.translate(w * 0.3 * s, 0)
          g.rotate(s * 0.24)
          g.fillStyle = '#43353a'
          g.fillRect(-5, -24, 10, 40)
          g.fillStyle = '#956045'
          g.fillRect(-4, -26, 6, 38)
          g.rotate(-s * 0.96)
          g.fillRect(-4, -26, 7, 42)
          g.restore()
        }
        g.restore()
      }
      if (b.kind === 'block') {
        g.fillStyle = '#202934'
        g.fillRect(x - 28, y - h * 0.24, 56, h * 0.52)
        for (let j = -3; j <= 3; j++) {
          g.fillStyle = j % 2 ? '#64514a' : '#505664'
          g.fillRect(x - 37, y + j * 17, 74, 8)
        }
      }
      for (let i = 0; i < 14; i++) {
        const xx = x + Math.sin(37 * i) * w * 0.34,
          yy = y + h * 0.21 + Math.cos(i * 18) * h * 0.12
        g.fillStyle = i % 3 === 0 ? b.color : i % 2 ? '#524e55' : '#363944'
        g.beginPath()
        g.moveTo(xx - w * 0.14, yy)
        g.lineTo(xx, yy - h * (0.06 + (i % 4) * 0.03))
        g.lineTo(xx + w * 0.13, yy + 5)
        g.fill()
      }
      if (b.kind === 'block')
        for (let i = -1; i <= 1; i += 2) {
          oval(x + i * 25, y + h * 0.28, 10, 10, '#192734')
          oval(x + i * 25, y + h * 0.28, 5, 5, '#818995')
        }
    }
    if (progress) {
      g.strokeStyle = '#95f0ca'
      g.lineWidth = 1.5
      g.strokeRect(x - w * 0.42, y + h * 0.38 - h * 0.78 * progress, w * 0.84, h * 0.78 * progress)
      g.fillStyle = '#a8ffcf'
      g.fillRect(x - w * 0.42, y + h * 0.38 - h * 0.78 * progress, w * 0.84, 3)
    }
    g.globalAlpha = 1
  }
  function paintParticle(p: Particle, dt: number) {
    const age = now - p.start,
      k = age / p.duration
    g.globalAlpha = clamp((1 - k) * 3)
    if (p.type === 'smoke') {
      g.globalAlpha *= 0.45 * (1 - k)
      oval(
        p.x + p.vx * age,
        p.y - 34 * age + p.vy * age * 0.4,
        p.size * (1 + k),
        p.size * (1 + k),
        p.color,
      )
    } else {
      move(p, dt)
      if (p.size > 6) oval(p.x, p.y, p.size * 0.6, p.size * 0.24, '#20223455')
      g.save()
      g.translate(p.x, p.y - p.z)
      g.rotate(p.angle)
      g.fillStyle = p.color
      const s = p.size
      if (p.type === 'wheel') {
        oval(0, 0, s, s, '#20232a')
        oval(0, 0, s * 0.5, s * 0.5, '#9ca8a7')
        g.fillStyle = '#414151'
        g.fillRect(0, 0, s / 2, 2)
      } else if (p.type === 'glass') {
        g.beginPath()
        g.moveTo(-s, s)
        g.lineTo(s, 0)
        g.lineTo(1, -s)
        g.fill()
      } else
        g.fillRect(
          -s / 2,
          -s / 2,
          p.type === 'timber' ? s * 2 : s,
          p.type === 'spark' ? 2 : s * 0.75,
        )
      g.restore()
    }
    g.globalAlpha = 1
  }
  function paint(targets: StreetTarget[], dt: number) {
    const byId = new Map(targets.map((b) => [b.key, b]))
    for (let i = pits.length - 1; i >= 0; i--) {
      const hit = pits[i],
        left = rebuild - now + hit.start
      if (left <= 0) {
        pits.splice(i, 1)
        continue
      }
      const r = hit.radius * 0.65
      g.globalAlpha = clamp(left * 2)
      // Fine radial fractures with two bends and chipped rims.
      g.save()
      g.translate(hit.x, hit.y)
      g.scale(1, 0.78)
      g.rotate((hit.start % 1) * tau)
      g.strokeStyle = '#2a2530ba'
      g.lineWidth = 1.7
      g.beginPath()
      for (let j = 0; j < 10; j++) {
        const a = j * 2.4,
          k = 1.06 + Math.sin(j * 13) * 0.29
        g.moveTo(Math.cos(a) * r * 0.48, Math.sin(a) * r * 0.48)
        g.lineTo(Math.cos(a + 0.13) * r * 0.85, Math.sin(a + 0.13) * r * 0.85)
        g.lineTo(Math.cos(a) * r * k, Math.sin(a) * r * k)
        g.lineTo(Math.cos(a + 0.08) * r * (k + 0.2), Math.sin(a + 0.08) * r * (k + 0.2))
      }
      g.stroke()
      g.restore()
      oval(hit.x, hit.y, r * 1.02, r * 0.76, '#231c2c73')
      oval(hit.x, hit.y, r * 0.9, r * 0.63, '#51423c')
      oval(hit.x, hit.y - 2, r * 0.8, r * 0.53, '#272932')
      for (let j = 0; j < 12; j++)
        oval(
          hit.x + Math.cos(j * 5.3) * r * 0.87,
          hit.y + Math.sin(j * 5.3) * r * 0.6,
          5,
          3,
          j % 2 ? '#675451' : '#84726a',
        )
      const age = now - hit.start
      if (age < 2.5 && prefs.smoke && animate) {
        g.globalAlpha = clamp(1 - age / 2.5)
        for (let j = 0; j < 8; j++) {
          const t = (j * 0.325 + age * 0.83) % 1
          oval(
            hit.x + Math.sin(j * 53) * r * 0.45,
            hit.y - t * 30 + Math.cos(j * 34) * 10,
            1.5,
            1.7,
            j % 2 ? '#f3933c' : '#ffc464',
          )
        }
      }
      g.globalAlpha = 1
    }
    for (const [id, d] of damaged) {
      const b = byId.get(id)
      if (d.until <= now) {
        mask(d.body, false)
        damaged.delete(id)
        continue
      }
      if (b?.nodes?.[0] !== d.body.nodes?.[0] || b?.element !== d.body.element) mask(d.body, false)
      if (b) {
        d.body = b
        if (d.cut) d.cut.draw(g, b, now, dt)
        else drawDamage(d)
      }
    }
    // Pooled display objects can change owners on the same tick.
    for (const [id, d] of damaged) if (byId.has(id)) mask(d.body, true)
    pieces.draw(g, now, dt, byId, damaged, frame, tip)
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]
      if (now - p.start >= p.duration) {
        particles[i] = particles.at(-1)!
        particles.pop()
      } else paintParticle(p, dt)
    }
    for (let i = waves.length - 1; i >= 0; i--) {
      const b = waves[i],
        k = clamp((now - b.start) / 0.52)
      if (k === 1) {
        waves.splice(i, 1)
        continue
      }
      const r = b.radius * (animate ? 1 - (1 - k) ** 3 : 0.8)
      g.globalAlpha = 1 - k
      ring(b.x, b.y, r, b.repair ? '#71f7ce' : '#ffb451', 2 + 6 * (1 - k))
      if (!b.repair && animate) {
        ring(b.x, b.y, r * 1.16, '#fff1c6', 1.5)
        const fire = r * (1 - k) ** 2 * 1.3
        star(b.x, b.y, fire * 1.35, '#df472f')
        star(b.x, b.y, fire, '#ff952e')
        star(b.x, b.y, fire * 0.65, '#ffe59e')
        oval(b.x, b.y, fire * 0.23, fire * 0.23, '#fff7d0')
      }
      g.globalAlpha = 1
    }
    for (const e of events) ring(e.x, e.y, 13, '#ffce74', 2)
  }
  return {
    update(f) {
      frame = f
      if (!enabled) return
      animate = f.motion && !lighter
      const dt = previous ? clamp(f.time - previous, 0.12) : 0
      previous = f.time
      now = f.time
      if (!canvas) attach()
      const res = Math.min(2, devicePixelRatio)
      const w = Math.round(f.canvas.clientWidth * res),
        h = Math.round(f.canvas.clientHeight * res)
      if (!w || !h) return
      if (w !== canvas!.width || h !== canvas!.height) {
        canvas!.width = w
        canvas!.height = h
      }
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.clearRect(0, 0, w, h)
      g.setTransform(
        res * f.scale * (f.mirrored ? -1 : 1),
        0,
        0,
        res * f.scale,
        res * f.origin,
        -res * f.offset * f.scale,
      )
      if (get(action) !== 'Laser') cancelLaser(canvas)
      const strokes: Stroke[] = []
      tip = ray.step(
        f,
        canvas!,
        (point) =>
          events.push({ ...point, radius: 6, start: now, laser: true, depth: 0, repair: false }),
        strokes,
      )
      if (
        pieces.active ||
        damaged.size ||
        events.length ||
        waves.length ||
        particles.length ||
        pits.length ||
        strokes.length
      ) {
        const targets = damaged.size || events.length || strokes.length ? f.targets() : []
        if (strokes.length) cutSurfaces(strokes, targets)
        for (let i = events.length - 1; i >= 0; i--) {
          if (events[i].start > now) continue
          const event = events.splice(i, 1)[0]
          detonate(event, targets)
        }
        paint(targets, dt)
      }
      if (shaking > now) {
        const mag = (shaking - now) * 19
        f.canvas.style.translate =
          mag * Math.cos(now * 84) + 'px ' + mag * Math.sin(now * 67) + 'px'
      } else if (f.canvas.style.translate) f.canvas.style.translate = ''
      ray.draw(g, f, tip, animate)
      if (aim && !tip) {
        const p = fromScreen(aim.x, aim.y, f),
          tool = get(action)
        const r =
          tool === 'Laser'
            ? 4
            : strength(press ? (performance.now() - press.time) / 1000 : 0, tool === 'Chain')
        const color = tool === 'Laser' ? '#ff7393' : tool === 'Repair' ? '#84f6ce' : '#ffca65'
        ring(p.x, p.y, 6, color, 2)
        g.setLineDash([5, 6])
        ring(p.x, p.y, r, color, 1.6)
        g.setLineDash([])
      }
    },
    dispose() {
      unsubscribe()
      subscribe()
      close()
    },
  }
}
