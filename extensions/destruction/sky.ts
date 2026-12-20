import type { SceneFrame } from '../../src/mods/sdk'
import { fromScreen } from './physics.mjs'

// An effect can cross the center divider. Input and data stay in their own lanes.
export function sky() {
  let canvas: HTMLCanvasElement | undefined
  const sheet = document.createElement('canvas')
  const ctx = sheet.getContext('2d')!
  let pixels: ImageData, words: Uint32Array
  return {
    get sheet() {
      return sheet
    },
    begin(f: SceneFrame, withCabin: boolean) {
      if (!canvas) {
        canvas = document.createElement('canvas')
        canvas.className = 'flightSurface'
        canvas.setAttribute('aria-hidden', 'true')
        canvas.style.cssText = 'position:fixed;left:0;pointer-events:none;z-index:5'
        document.body.appendChild(canvas)
      }
      const rect = f.canvas.getBoundingClientRect()
      const res = Math.min(1.5, devicePixelRatio)
      const width = Math.round(innerWidth * res),
        height = Math.round(rect.height * res)
      if (width !== canvas.width || height !== canvas.height) {
        canvas.width = width
        canvas.height = height
        canvas.style.width = innerWidth + 'px'
        canvas.style.height = rect.height + 'px'
      }
      canvas.style.top = rect.top + 'px'
      const g = canvas.getContext('2d')!
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.clearRect(0, 0, width, height)
      g.setTransform(
        res * f.scale * (f.mirrored ? -1 : 1),
        0,
        0,
        res * f.scale,
        res * (rect.left + f.origin),
        -res * f.scale * f.offset,
      )
      const a = fromScreen(-rect.left, 0, f),
        b = fromScreen(innerWidth - rect.left, rect.height, f)
      const bounds = { left: Math.min(a.x, b.x), right: Math.max(a.x, b.x), top: a.y, bottom: b.y }
      const w = bounds.right - bounds.left,
        h = bounds.bottom - bounds.top
      const scale = Math.min(1, Math.sqrt(1100000 / Math.max(1, w * h)))
      if (withCabin) {
        if (
          !pixels ||
          sheet.width !== Math.ceil(w * scale) ||
          sheet.height !== Math.ceil(h * scale)
        ) {
          sheet.width = Math.max(1, Math.ceil(w * scale))
          sheet.height = Math.max(1, Math.ceil(h * scale))
          pixels = ctx.createImageData(sheet.width, sheet.height)
          words = new Uint32Array(pixels.data.buffer)
        }
        words.fill(0)
      }
      return {
        g,
        bounds,
        words,
        scale,
        width: sheet.width,
        height: sheet.height,
        flush() {
          ctx.putImageData(pixels, 0, 0)
          g.drawImage(sheet, bounds.left, bounds.top, w, h)
        },
      }
    },
    clear() {
      canvas?.remove()
      canvas = undefined
    },
  }
}
export type Sky = ReturnType<ReturnType<typeof sky>['begin']>
