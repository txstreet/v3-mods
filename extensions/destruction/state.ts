import { writable } from 'svelte/store'
export const armed = writable(false)
export const action = writable<'Burst' | 'Chain' | 'Laser' | 'Repair'>('Burst')
export const reset = writable(0)
export const tally = writable({ hits: 0, combo: 0, at: 0, best: 0 })
export function repair() {
  reset.update((n) => n + 1)
  tally.set({ hits: 0, combo: 0, at: 0, best: 0 })
}
export function stop() {
  armed.set(false)
  action.set('Burst')
  repair()
}
export function score(n: number) {
  if (!n) return
  const now = performance.now()
  tally.update((s) => {
    const combo = (now - s.at < 1800 ? s.combo : 0) + n
    return { hits: s.hits + n, at: now, combo, best: Math.max(s.best, combo) }
  })
}
