// Burn a swept capsule into target-local texels. A partial incision stays
// connected, including across separate pointer gestures. Samples are ordered.
export function traceCut(mask, w, h, ax, ay, bx, by, radius, mark) {
  const dx = bx - ax,
    dy = by - ay
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy)))
  let removed = 0
  for (let i = 0; i <= steps; i++) {
    const x = ax + (i * dx) / steps,
      y = ay + (i * dy) / steps
    if (x < -radius || y < -radius || x > w + radius || y > h + radius) continue
    for (let v = Math.max(0, Math.floor(y - radius)); v < Math.min(h, y + radius); v++)
      for (let u = Math.max(0, Math.floor(x - radius)); u < Math.min(w, x + radius); u++) {
        const k = v * w + u
        if (!mask[k] || (u + 0.5 - x) ** 2 + (v + 0.5 - y) ** 2 > radius * radius) continue
        mask[k] = 0
        removed++
        mark?.(k)
      }
  }
  return removed
}
// Four-way connectivity prevents the two sides of a diagonal from being
// held together by one corner. The caller owns scratch storage for a stroke.
export function islands(mask, w, h, labels, queue) {
  labels.fill(0)
  const groups = []
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || labels[i]) continue
    const id = groups.length + 1
    let count = 0,
      read = 0,
      lo = w,
      hi = 0,
      top = h,
      bottom = 0,
      xsum = 0,
      ysum = 0
    function add(k) {
      if (mask[k] && !labels[k]) {
        queue[count++] = k
        labels[k] = id
      }
    }
    add(i)
    while (read < count) {
      const k = queue[read++],
        x = k % w,
        y = Math.floor(k / w)
      xsum += x
      ysum += y
      lo = Math.min(lo, x)
      hi = Math.max(hi, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
      if (x > 0) add(k - 1)
      if (x < w - 1) add(k + 1)
      if (y > 0) add(k - w)
      if (y < h - 1) add(k + w)
    }
    groups.push({
      id,
      count,
      lo,
      top,
      w: hi - lo + 1,
      h: bottom - top + 1,
      cx: xsum / count + 0.5,
      cy: ysum / count + 0.5,
    })
  }
  return groups.sort((a, b) => b.count - a.count)
}
