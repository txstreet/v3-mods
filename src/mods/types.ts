import type { Chain } from '../features'
export type Companion = {
  count: number
  motion: 'waddle' | 'float'
  shapes: ['oval' | 'poly', string, ...number[]][]
}
export type Visual = {
  chains: Chain[]
  oneIn?: number
  minimumFee?: number
  minimumSize?: number
  tint?: string
  ring?: string
  label?: 'fee' | 'size'
  scale?: number
  companion?: Companion
}
export type Network = { symbol: string; name: string; color: string; relay: string }
export type Mod = {
  api: 1
  id: string
  name: string
  author: string
  version: string
  description: string
  code?: string[]
  source?: string
  controls?: Record<string, import('./sdk').Setting>
  provides?: string[]
  requires?: string[]
  optional?: string[]
  exclusive?: string[]
  hosts?: string[]
  website?: string
  visual?: Visual
  network?: Network
  provider?: { relay: string; source: string; pollMs: number }
}
export type Item = { mod: Mod; origin: string; enabled: boolean }
