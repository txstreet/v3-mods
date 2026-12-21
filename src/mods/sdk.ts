// Shared API for bundled and explicitly trusted browser extensions.
import type { Component } from 'svelte'
import type { Container, Graphics } from 'pixi.js'
import type { Chain, Feature } from '../features'
import type { Block, Transaction } from '../live'
import type { Pool } from '../mempool'
import type { Traffic } from '../traffic'
import type { Shop } from '../storefront'
import type { Mod, Network } from './types'
export type Preferences = Readonly<Record<string, string | boolean>>
export type Setting =
  { label: string; initial: boolean } | { label: string; initial: string; choices: string[] }
export interface Core {
  'txstreet.blocks@1': typeof import('../live').observe
  'txstreet.pool@1': typeof import('../mempool').observePool
  'txstreet.reconcile@1': typeof import('../projections.mjs').reconcilePool
  'txstreet.forecast@1': typeof import('../mempool').forecast
  'txstreet.inventory@1': typeof import('../seating.mjs').streetInventory
  'txstreet.seating@1': typeof import('../seating.mjs').seating
  'txstreet.route@1': (
    url: URL,
    services: Services,
  ) => Component<{ url: URL; services: Services }> | undefined
  'txstreet.lane@1': Component<{ chain: string; mirrored: boolean; host: Host }> | undefined
}
export interface Services {
  get<K extends keyof Core>(key: K): Core[K]
  get<T = unknown>(key: string): T | undefined
  owner(key: string): string | undefined
}
export type Host = {
  readonly services: Services
  readonly sceneMods: Running[]
  readonly skin?: Skin
  readonly heads: Readonly<Record<string, Block | null | undefined>>
  readonly pools: Readonly<Record<string, Pool | null | undefined>>
  readonly streets: Readonly<Partial<Record<string, Traffic>>>
  readonly visible: readonly string[]
  inspect: (chain: string, id: string) => void
  address: (chain: Chain, id: string) => void
  block: (chain: string, block: Block) => void
  open: (id: string) => void
  launch: (id: string) => void
}
export type SlotProps = {
  prefs: Preferences
  host?: Host
  network?: Network
  record?: { chain: Chain; kind: 'tx' | 'block' | 'address'; id: string }
}
export type Skin = {
  id: string
  name: string
  swatch: string
  tile?: (
    ctx: CanvasRenderingContext2D,
    bounds: { left: number; curb: number; right: number; height: number },
  ) => void
  shop?: (ctx: CanvasRenderingContext2D, shop: Shop, seed: number, sign: number) => void
  bus?: (parts: { front: Graphics; shell: Graphics; rear: Graphics; chain: string }) => void
  colors?: (chain: string) => [number, number, number]
  progress?: number
  damage?: Partial<Record<StreetTarget['kind'], DamageArt>>
}
export type DamageArt = {
  chips?: readonly string[]
  material?: 'metal' | 'wood' | 'stone' | 'glass'
  // Draw in a centered target-local coordinate system, with the original width and height.
  wreck?: (ctx: CanvasRenderingContext2D, width: number, height: number) => void
}
export type StreetTarget = {
  key: string
  kind: 'shop' | 'block' | 'transaction' | 'signal' | 'scenery'
  x: number
  y: number
  width: number
  height: number
  color: string
  occupants?: readonly (string | { id: string })[]
  seat?: (id: string) => { x: number; y: number; diameter: number } | undefined
  nodes?: Container[]
  element?: HTMLElement
}
export type NativeVisual = (typeof import('./visuals.mjs').nativeVisuals)[number]
export type SceneFrame = {
  canvas: HTMLCanvasElement
  offset: number
  scale: number
  origin: number
  targets: () => StreetTarget[]
  // Visual only, for this render frame. Pass a transaction ID without the tx: prefix.
  hideTransaction?: (id: string) => void
  // Per pane and update. Requests combine across mods and expire automatically.
  hideVisual: (name: NativeVisual) => void
  hideHoverPaths: () => void
  // Publish to this chain's Data → Stats until replaced, removed (null) or disposed.
  stat: (label: string, value: number | string | null) => void
  // Snapshot only on an interaction. Rendering a node involves GPU readback.
  capture: (target: StreetTarget) => HTMLCanvasElement | undefined
  damage?: Skin['damage']
  matrix: boolean
  chain: string
  time: number
  camera: number
  height: number
  motion: boolean
  head: Block | null
  live?: Traffic
  mirrored: boolean
}
export type Layer = { update: (frame: SceneFrame) => void; dispose?: () => void }
// fee is the rate per size unit. Amounts and totals are display strings with units.
export type StreetRow = {
  id: string
  fee: number
  size: number
  activity?: string
  amount?: string
  paid?: string
  seen?: number
}
export type StreetSnapshot = {
  block: {
    id: string
    parent: string
    height: number
    timestamp: number // Unix seconds
    limit: number
    used: number
    producer?: string
    rows: StreetRow[]
  }
  pending: StreetRow[] | null // null = unavailable, [] = observed empty
  stats?: Record<string, string | number>
  // Optional chain-specific ordered block templates, nearest first.
  projections?: string[][]
}
export type Hooks = {
  // Exclusive policy hooks. Scores are separate from actual fees.
  rank?: (
    row: Readonly<Transaction>,
    chain: Chain,
    normal: number,
    base: number | undefined,
    prefs: Preferences,
  ) => number
  estimateGas?: (
    row: Readonly<Transaction>,
    history: readonly Block[],
    prefs: Preferences,
  ) => number
  // Custom HTTP/data protocols normalize to the same internal records.
  fetchStreet?: (
    network: Network,
    signal: AbortSignal,
    prefs: Preferences,
  ) => Promise<StreetSnapshot>
  fetchHead?: (network: Network, signal: AbortSignal, prefs: Preferences) => Promise<unknown>
  decodePool?: (wire: unknown, prefs: Preferences) => unknown
  theme?: Skin
  layer?: (root: Container, chain: string, prefs: Preferences, graphics: () => Graphics) => Layer
  decoration?: (prefs: Preferences) => Feature['decorate']
  start?: (host: Host, prefs: Preferences) => void | (() => void)
  toolbar?: Component<SlotProps>
  overlay?: Component<SlotProps>
  record?: Component<SlotProps>
  settings?: Component<SlotProps>
  app?: Component<SlotProps>
  tool?: Component<SlotProps>
  street?: Component<SlotProps>
  preview?: Component<SlotProps>
}
export type Extension = {
  // Opt-in for reviewed bundled games only. Return a session cleanup function.
  play?: (exit: () => void) => () => void
  // Only for txstreet.lane@1 replacements that host themes and layers.
  sceneApi?: 1
  provide?: Partial<Core> & Record<string, unknown>
  requires?: string[]
  optional?: string[]
  exclusive?: string[]
  hosts?: string[]
  manifest: Omit<
    Mod,
    'code' | 'source' | 'controls' | 'hosts' | 'provides' | 'requires' | 'optional' | 'exclusive'
  >
  settings?: Record<string, Setting>
  hooks: Hooks
}
export type Running = Extension & { prefs: Preferences }
export const defineMod = (mod: Extension) => mod
