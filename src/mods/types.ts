export type Network = {
  symbol: string
  name: string
  color: string
  relay: string
  glyph?: string
  feeUnit?: string
  sizeUnit?: string
  pollMs?: number
  shops?: { id: string; name: string; color?: string; icon?: string }[]
}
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
  network?: Network
  provider?: { relay: string; source: string; pollMs: number }
}
export type Item = { mod: Mod; origin: string; enabled: boolean; approval?: string }
