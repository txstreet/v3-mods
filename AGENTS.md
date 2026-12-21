# TxStreet mod guide

## Browser installation

Create a mod in **Mods → Create**. Describe your idea, send the prompt to your agent and paste the response back. Select **Review extension**, inspect the code and choose **Confirm & enable**. Use **Installed** to edit, download, disable or remove it. If review fails, send **Copy fix request** to the same agent.

### For coding agents

Return one complete TypeScript code block. Import { defineMod } from '../../src/mods/sdk'. Use export default defineMod({ manifest, hooks }) with api: 1, id, name, author, version, description.

Use hooks or services for single and split views. Coins use manifest.network + hooks.fetchStreet. hooks.layer() returns { update(frame) }. frame.time uses seconds. frame.stat(label, value) → Data → Stats. frame.hideHoverPaths() hides routes.

Declare replacements and clean up. [SDK](https://raw.githubusercontent.com/txstreet/v3-mods/main/AGENTS.md)

Use a unique lowercase id up to 40 characters, a version like 1.0.0, a name and author up to 50 characters each and a description up to 240. Keep the source under 98,304 characters. Optional settings map keys to `{label, initial: true}` or `{label, initial: 'a', choices: ['a','b']}`. Keep module scope inert. TxStreet inspects declarations in isolation before approval. After approval the module runs directly in the app with real DOM, storage, network and Pixi access. Only enable trusted code. The warning identifies declared replacements. It cannot predict arbitrary behavior.

### Choose the API

Use `manifest.api: 1` for every mod. Omit top-level `sceneApi` for ordinary layers, themes and stats. Only a replacement for `txstreet.lane@1` that hosts other mods’ layers and themes should declare `sceneApi: 1`.

- A pasted extension can use the [same hooks and services](#code-contract) as a bundled mod. Return one self-contained file. The SDK is the only runtime import available for pasted TypeScript. Put browser access inside callbacks. Use a bundled project for package imports and compiled Svelte files.
- Use `hooks.layer(root, chain, prefs, graphics)` for a pane. It returns `{ update(frame), dispose() }`. Module state is shared across panes, layer state belongs to one pane. A layer can publish stats or control native visuals without drawing anything.
- **Data → Stats** · Call `frame.stat('My label', value)` to publish a number or short string for the current chain. Pass null to remove it. Values persist until changed or the layer ends. Up to 16 labels per mod per pane, 48 characters per label and 80 per text value. Rows appear only in the street Stats panel and its detached window. For a shared one-second value, compare `Math.floor(frame.time)` with a module-level second, update the shared value on change and call `frame.stat` in both panes.
- **Stat interactions** · A custom stat row carries `data-chain` and `data-mod-id`. Scope click handlers to your own rows and use the chain to target the correct pane. Remove listeners on disable.
- **Native visuals** · Call `frame.hideHoverPaths()` on each update to hide transaction route lines, including the segment inside a block. Tooltips, outlines, portraits and clicks stay active. `frame.hideVisual(name)` accepts `hoverPaths`, `hoverTooltips`, `tileOutlines` or `tilePortraits`. Requests combine per pane and reset each frame.
- **New coin or chain** · Use [native coins](#native-coins) for both browser and bundled mods. The host renders the street from your data.
- **App and data** · Use `hooks.start(host, prefs)` for app-wide behavior and custom DOM. Return a cleanup function. Use `rank`, `estimateGas`, `decoration`, `theme`, `fetchStreet` or `decodePool` for their native features. Use top-level `provide` for versioned replacements and declare dependencies, exclusive resources and network hosts. Check [SDK types](https://github.com/txstreet/v3-frontend/blob/main/src/mods/sdk.ts) before writing code.
- Review runs the module initializer without browser globals. It does not run the hooks or certify safety. Changes to approved source require a fresh decision. Open `/mods?mods=off` to recover. Existing isolated installations need approval before direct access.

### Minimal example

```ts
import { defineMod } from '../../src/mods/sdk'

export default defineMod({
  manifest: {
    api: 1,
    id: 'block-marker',
    version: '1.0.0',
    name: 'Block marker',
    author: 'TxStreet',
    description: 'Mark visible blocks with a mint dot.',
  },
  hooks: {
    layer(_root, _chain, _prefs, graphics) {
      const g = graphics()
      let next = 0
      return {
        update(frame) {
          if (frame.time < next) return
          next = frame.time + 0.2
          g.clear()
          for (const t of frame.targets()) {
            if (t.kind === 'block') g.circle(t.x, t.y, 5).fill(0x56e2b0)
          }
        },
        dispose() {
          g.clear()
        },
      }
    },
  },
})
```

### Drawing and data

- Allocate drawings once with `const g = graphics()`. The host owns the root and clears it on disposal. Use `g.clear()` before redrawing. Release listeners, timers and external resources in `dispose()`.
- Use `frame.time` in seconds. Honor `frame.motion` and handle an empty street. Use `frame.head`, `frame.live`, `frame.canvas`, `frame.offset`, `frame.scale`, `frame.origin`, `frame.height` and `frame.mirrored` for data and coordinates.
- Call `frame.targets()` only as needed. It exposes live transaction, block, shop, signal and scenery targets. Their display nodes are recycled. Use `frame.hideTransaction?.(id)` each frame to hide a sprite. Avoid changing shared data.

### Native coins

When asked for a new coin, return one `defineMod` module with `manifest.network` and `hooks.fetchStreet`. TxStreet registers a normal picker entry, supports either side of a split, and owns the street graphics, block maps, shop activity, transaction portraits and Data tabs. No overlay, DOM, scene replacement or separate renderer is needed. The lowercase symbol becomes the lane ID in `frame.chain`, `host.visible`, `host.heads`, `host.pools` and `host.streets`. Routes such as `/v/abc` and `/v/btc-abc` require the mod enabled on the viewing device. `host.inspect(symbol, txid)` and `host.block(symbol, block)` open observed records. Standalone explorer pages, address lookup and indexed historical search use the built-in networks.

Use this shape when the relay already returns a StreetSnapshot. Replace the example origin and path with a verified public endpoint, or translate a real chain API inside the hook.

```ts
import { defineMod } from '../../src/mods/sdk'
export default defineMod({
  manifest: {
    api: 1, id: 'abc-street', version: '1.0.0', author: 'Community',
    name: 'ABC street', description: 'Block and pending activity on ABC.',
    network: {
      symbol: 'abc', name: 'ABC', color: '#417ebc', glyph: 'A',
      relay: 'https://example.org', feeUnit: 'atoms/byte', sizeUnit: 'bytes',
      pollMs: 5000, shops: [{ id: 'payments', name: 'Payments', icon: 'P' }]
    }
  },
  hosts: ['https://example.org'],
  hooks: {
    async fetchStreet(network, signal, prefs) {
      const response = await fetch(network.relay + '/snapshot', { signal, credentials: 'omit' })
      if (!response.ok) throw Error('Feed unavailable')
      return await response.json()
    }
  }
})
```

- Require an unused `symbol` of 2–10 lowercase alphanumerics starting with a letter. ETH, BTC, LTC, ARB, ARBI, ARBITRUM and BASE are reserved. Provide a name up to 40 characters, #RRGGBB color and public HTTPS relay base URL without credentials, query or fragment. Declare origins in `hosts`. Check browser CORS and rate limits. Never embed a key. Explain if a relay is required.
- Optional fields include `glyph` (1–3 characters), `feeUnit`, `sizeUnit` (up to 24 characters each), `pollMs` (1000–60000, default 5000) and up to 18 `shops` with unique lowercase slug id, name and optional color and icon. Set each row’s `activity` to its shop id. Unclassified rows use the first shop. Omitting shops creates one network storefront.
- Return `{block, pending, stats?, projections?}` per poll. A confirmed block has `{id, parent, height, timestamp, used, limit, rows, producer?}`. Use hashes for id and parent, Unix seconds for timestamp and a positive limit in the same capacity units as used and row size. Supply confirmed rows in inclusion order. The last 12 observed linked blocks remain inspectable. A changed parent drops incompatible history.
- A row has `{id, fee, size, activity?, amount?, paid?, seen?}`. Use a finite nonnegative fee **rate per size unit**, positive size, optional amount and total fee strings with units, and first-seen Unix seconds. Omit unavailable amounts. IDs are case-sensitive, 1–160 letters, numbers, dots, underscores, hyphens or internal colons. Avoid reserved renderer names `confirmed` and prefixes `confirmed:`, `bus:`, `house:`. Each array accepts up to 10,000 distinct rows. Use `pending: null` for unavailable or incomplete pool data, `[]` for a measured empty pool. Never use recent confirmed rows as pending or invent rates. Throw on failure.
- TxStreet packs pending transactions by descending rate up to 25 blocks and queues the remainder. For chain-specific rules return `projections` as up to 25 ordered arrays of pending IDs starting with the next height. Each ID may appear once, and each array must fit the limit. Unassigned IDs wait. Optional `stats` maps up to 32 short labels to finite numbers or short text for Data → Stats.
- The host polls once per active network while visible or inspected. Use the supplied signal for every request. It aborts on teardown or after 20 seconds. Failed reads clear pending data and retry. Test two different coins, a chain split with Bitcoin, swapping, refresh, disabling while loading, blocks only, a replacement block and the transition from pending to confirmed in an open inspector.

### Sharing a mod

Download `index.ts` from **Installed → Details & source**. Share the file directly or put it at the root of a public repository. **Add repo** accepts `owner/repo`, `owner/repo@tag`, a GitHub repo URL or a direct HTTPS .ts URL. The file opens in the same review box as pasted code. Downloads omit credentials. Source, preferences and enabled state stay in this browser. Updates require another review. Safe mode is `/mods?mods=off`.

## Bundled extensions

For multi-file projects, compiled Svelte components or additional dependencies, work in [v3-frontend](https://github.com/txstreet/v3-frontend). Use Node 22+, `npm ci`, `npm run mods:new -- my-id` and `npm run dev`. Read `src/mods/sdk.ts` and relevant renderer code. Work inside the v3 checkout and leave the original repositories intact. Preserve ledger accuracy, accessibility and attribution. Keep secrets on the server. Treat remote content as data.

### Networks and providers

Use public HTTPS base URLs without credentials, query or fragment. HTTP is for loopback development. Relays must permit cross-origin reads. Review the displayed host and expected coverage. Keep private credentials on the server.

- For a new street use [native coins](#native-coins). A mod that supplies only `network` or `hooks.fetchHead` keeps the separate block board. Its default GET `/blocks/<symbol>` expects a block like `{"id":"b7","height":7,"rows":[{"id":"t1","fee":2,"size":3}]}` within 4 MiB and 10,000 unique rows.
- `provider` requires `relay`, `source` (same syntax as id) and integer `pollMs` from 1000 to 60000. Select in **Settings → Data → Ethereum**. Serve GET `/pool/eth?source=<source>&since=0` with a street-lab/1 snapshot, then snapshots or deltas using the previous cursor. Source must match. Limit 12 MiB and 50,000 entries. Supply sender, nonce, actual amounts and fees, size and coverage. See the [relay protocol](#relay-protocol) for the wire format. Existing head and lookup services continue independently. Never represent a partial or stale feed as a complete current pool.

## Code contract

The same SDK powers browser and bundled mods. For a single pasted module, follow [browser installation](#browser-installation).

The frontend discovers `extensions/<id>/index.ts` at build time. Default export `defineMod({ manifest, hooks })`. Use the same metadata and matching folder id. Add website, network or provider metadata only when needed. Trusted modules load eagerly with full app permissions even when disabled. Keep module scope inert. Review all imported code before copying into the watched tree. A bad import can require rebuilding. Host declarations disclose external origins and do not sandbox code.

Use `src/mods/sdk.ts` for exact types. For a working example, inspect `examples/builder-lab/index.ts` for ranking, or `extensions/destruction/scene.ts` for a pointer-driven layer. New extensions start disabled.

### Minimal tool

```ts
// extensions/chain-clock/index.ts
import { defineMod } from '../../src/mods/sdk'
import Clock from './Clock.svelte'

export default defineMod({
  manifest: {
    api: 1, id: 'chain-clock', version: '1.0.0', name: 'Chain clock',
    author: 'Your name', description: 'Follow the latest Ethereum block.'
  },
  settings: { showHeight: { label: 'Show height', initial: true } },
  hooks: { tool: Clock }
})
```

```svelte
<!-- extensions/chain-clock/Clock.svelte -->
<script lang="ts">
  import type { SlotProps } from '../../src/mods/sdk'
  let {host, prefs}: SlotProps = $props()
  const head = $derived(host?.heads.eth)
</script>
{#if host && head}
  <button onclick={() => head && host?.block('eth', head)}>
    {prefs.showHeight ? '#' + head.height : 'Open current block'}
  </button>
{:else}Open an Ethereum street to see its latest block.{/if}
```

### Hooks

| Hook | When to use it |
| --- | --- |
| start | Per visualizer session. Return cleanup. Use the host getters for current data and open native inspectors with inspect, address or block. |
| toolbar, overlay, tool, app | Mount Svelte UI in the header, on the visualizer, in a taskbar window or as a full-screen experience. Use host.open(id) or host.launch(id) for the latter two. |
| record | Add an action on a tx, address or block header. The standalone share page provides record and prefs with no street host. |
| settings, preview | Extra controls in Settings → Mods and a library cover. Simple toggles and choices are generated from settings, persisted per id and shown in Installed as well. |
| theme, layer, decoration | Cached canvas pavement and storefronts, block graphics, lifecycle-managed Pixi layers and per-transaction decoration. The fourth layer argument constructs a Graphics child without loading Pixi on the library page. |
| rank | Return a finite nonnegative strategy score from a transaction, chain, normal bid, next base fee and preferences. ETH competes at each eligible nonce. BTC combines ancestor bids weighted by size. An LTC aggregate has no per-transaction order. |
| estimateGas | Return a gas estimate for a reconciled ETH row using confirmed history. Invalid values fall back to the built-in model. |
| fetchStreet | Add a [native coin](#native-coins) using its own real block and pending feed in the normal picker and lanes. |
| fetchHead, street | Optional standalone board adapters for a mod that only needs a window. |
| decodePool | Include provider metadata. Translate the body returned by the Ethereum pool URL to street-lab/1 JSON before canonical validation. The selected provider controls pending data only. |

A mod can supply several hooks. Exclusive themes, ranking and gas estimators are checked on activation. UI contributions can coexist. A custom overlay can still occupy the same pixels as another. Use small, scoped components and avoid global selectors. Theme and visual art can coexist. Runtime hooks receive read-only domain data by convention. Treat the host as shared. Never mutate ledger rows. Confirmation checks, base-fee eligibility, block capacity, parent order and nonce gates remain host-owned. A new core requirement should become a small typed hook with tests.

### Large mods and outside assets

Only bundled games with a play hook can be requested with `?play=<id>`. A link opens a confirmation dialog. Selecting Enable & start runs the game for this visit without installing it. A reload asks again. A URL cannot supply code, load a repository or approve an extension.

A failed start or a thrown street layer initialization or update disables the affected installed mod. Return cleanup from start and dispose each layer’s listeners, timers and graphics. For recovery, open `/mods?mods=off` and remove or disable the problem extension under Installed.

Approved browser mods and bundled extensions run with the frontend’s permissions. The code registry eagerly imports bundled entry modules even while disabled. Keep imports inert and lazy-load large game views and assets when opened. Review dependencies and external services before adding a directory. Declare HTTPS and WSS origins in `hosts`. These are shown before activation. They describe intent and do not sandbox JavaScript. The optional asset helper in `src/mods/assets.mjs` checks declared HTTPS origins and bounds each response. Supply an AbortSignal, revoke object URLs, release GPU textures, and close subscriptions on teardown. A multiplayer mod operates its own server and can consume host heads and pools. It cannot obtain relay credentials from this API.

Use localStorage for preferences only. Put larger application state in a namespaced IndexedDB database. Clear timers, workers and subscriptions on unmount. Do not make requests from per-frame callbacks. A custom BTC strategy can require replanning large inventories on the UI thread. Measure with ?perf=1 before recommending it as a default.

### Versioned services and replacing the core

A hook adds behavior to the stock host. A service supplies a whole implementation. Each id ends with its major version. Use a namespace you own. Different major versions may coexist. To introduce a breaking contract, publish both versions during migration. The host reserves txstreet.*. See Core and Services in src/mods/sdk.ts for the exact types.

```ts
// In defineMod, alongside manifest and hooks
provide: {
  'example.score@1': (bytes: number) => Math.sqrt(bytes),
  'txstreet.route@1': url => url.pathname === '/play' ? GamePage : undefined,
}
```

A consumer declares `requires: ['example.score@1']` and reads `host.services.get<(bytes: number) => number>('example.score@1')`. Avoid top-level imports of another mod. Registration is static, while activation follows dependencies. Missing and cyclic dependencies cannot activate. Removing a provider suspends dependent mods until its return. Two mods cannot own the same exact key. Only confirm a change after reviewing which provider will be disabled. Call services.owner(key) to identify the provider. To extend a standard implementation call the original implementation from its source module.

| Core service | Scope |
| --- | --- |
| `txstreet.route@1` | Return a route component or fall through. The host retains /mods. |
| `txstreet.lane@1` | Replace each street renderer. |
| `txstreet.blocks@1`, `txstreet.pool@1` | Subscribe to built-in chains and provide unsubscribe functions. |
| `txstreet.reconcile@1`, `txstreet.forecast@1` | Reconcile pending activity or replace projections. Label simulations. |
| `txstreet.inventory@1`, `txstreet.seating@1` | Choose visible transactions and block assignments. |

A provider change remounts the host session. Missing or cyclic dependencies block activation. A dependent suspends if its provider goes away. A duplicate network symbol, service, theme, rank or gas estimator requires conflict review. Other hooks can coexist. Shared UI space still needs testing.

A service provider change remounts the street to retire old subscriptions, graphics and caches together. Keep service exports inert and use start or Svelte onMount for work that needs cleanup. Full overrides are trusted and can change the meaning of the displayed data. Clearly label alternate simulations. When only changing candidate scores, use rank so the standard validity checks still apply. Built-in routes still have fixed chain aliases and shared lookup formats. Use a custom route for a completely new protocol or add a versioned core integration point where needed.

The library at /mods stays outside replacement routing. Add ?mods=off to load a default session without changing saved preferences. This skips activation, but a broken top-level import can still require a new build. Keep large modules behind dynamic imports. The API is experimental until independent extensions have exercised these contracts.

**Scene.** `layer` gets a dedicated root, chain, preferences and graphics factory. Return `update(frame)` and optional `dispose()`. Time is in seconds. Convert pointer positions relative to the canvas using `x = (localX - origin) / (mirrored ? -scale : scale)` and `y = localY / scale + offset`. Call `frame.targets()` only when needed. A shop, block, transaction, signal or scenery target includes a key, center, dimensions and transient display handles. Track by key within a pane. Render nodes are recycled. Respect reduced motion and handle both mirror directions. See `extensions/destruction/scene.ts`.

## Building mods that work together

**Start with the behavior another mod can rely on.** A mod can replace a renderer, provide data, draw a layer and add controls in one package. Review each responsibility separately. The library can compare declarations. It cannot prove that two arbitrary programs cooperate or that a data source is accurate.

### Start here, including when using an AI agent

1. Write one observable result. List the inputs it needs, who owns them, what changes on screen and how a user exits. Inspect the example closest to the job. Keep the smallest change that delivers the result.
2. Choose the required services and settings. Declare only capabilities the extension uses.
3. Read `src/mods/sdk.ts`. Use an existing hook if it fits. Depend on a versioned service when another mod owns the state. Never reach into another mod's folder, hidden DOM, storage keys or implementation variables. Promote a missing shared concept into the SDK with an example, fallback and test.
4. Review what happens in both installation orders and after a provider disappears. A dependency must describe what the consumer actually needs. Use a separate ID for a remix. Attribute the original author.
5. Deliver the report below with a reproducible example and the tests you actually ran. Label untested combinations. Never promise universal compatibility.

### Choose a relationship

| Relationship | Use when | What the host does |
| --- | --- | --- |
| Independent | A panel or passive layer adds information | Runs multiple contributions. It cannot detect overlapping pixels or competing side effects. |
| Required service | The result is meaningless without a capability | `requires` blocks activation when unavailable. A lost provider suspends downstream consumers until it returns. |
| Optional service | The feature still has a useful fallback | `optional` exposes the missing capability during review. The implementation must check for absence and implement the fallback. |
| Exclusive resource | Two implementations would fight for the same control or surface | Matching `exclusive` names require explicit conflict resolution. Resource ownership lasts while the mod is enabled. |
| Replacement | A service implementation takes over a core responsibility | `provide` exposes one owner per exact service key. Activating a conflicting owner requires a switch. |
| Semantic risk | Inputs are structurally valid but may mean different things | Review warns about a custom forecast plus a ranking or gas policy and a custom pool plus a provider. The authors must verify results. |

#### Example of a consumer

A dashboard requires a documented quote contract and can add optional project labels. This example assumes another extension publishes these community services. They are not built in.

```ts
import { defineMod } from '../../src/mods/sdk'

type Quotes = { subscribe(listener: (quote: {chain:string, usd:number, atMs:number}) => void): () => void }
type Labels = { lookup(chain:string, id:string): string | undefined }

export default defineMod({
  manifest: {
    api: 1, id: 'quote-monitor', version: '1.0.0', name: 'Quote monitor',
    author: 'Local creator', description: 'Monitor available USD quotes.'
  },
  requires: ['example.quotes@1'],
  optional: ['example.labels@1'],
  hooks: {
    start(host) {
      const quotes = host.services.get<Quotes>('example.quotes@1')
      const labels = host.services.get<Labels>('example.labels@1')
      if (!quotes) return
      return quotes.subscribe(q => {
        if (!Number.isFinite(q.usd) || q.usd < 0 || !Number.isFinite(q.atMs)) return
        const label = labels?.lookup(q.chain, 'native') ?? q.chain.toUpperCase()
        console.info(label, q.usd, q.atMs)
      })
    }
  }
})
```

The producer exports `provide: { 'example.quotes@1': quotes }`. Construct inert services at import time. Start work on subscription and stop it on final unsubscribe. Publish types and fixtures with the service. A TypeScript type argument does not validate runtime input.

**Service keys.** Use a namespace you control and a positive major number. Only the host defines `txstreet.*`. A consumer of `example.quotes@1` cannot assume @2 is equivalent. During migration publish both majors through adapters, test both and announce the old version's retirement. Avoid cycles. Declare outputs only once and never require your own output. Core defaults satisfy core keys. A mod that depends on one particular algorithm needs a more specific community service.

**Resource names.** Use the exact shared names below. They are case-sensitive, dotted and unversioned. Prefer a normal toolbar contribution, tool or passive layer if you can coexist. Reserve only resources you must own. There is no wildcard matching.

| Shared resource | Reserve when |
| --- | --- |
| `street.pointer` | Taking over street clicks, taps or drags |
| `street.camera-shake` | Writing to the street canvas translation |
| `street.scroll` | Replacing navigation or wheel handling |
| `overlay.bottom-center` | Placing a fixed control tray above the taskbar |
| `input.key.k` | Claiming a global keyboard shortcut, here K. Check native shortcuts first. |
| `audio.music` | Replacing the background soundtrack |

Use `exclusive: ['street.pointer', 'overlay.bottom-center']` at the top level of the code extension. Two claims conflict even on different chains. Input claims do not intercept events for you. Release pointer capture, stop effects on blur and cancel, leave text fields and the recovery path usable, and respect reduced motion. New resource names are conventions. A mod that fails to declare a resource can still interfere.

### Data and simulation

**Before naming a service**, specify chain and network identity, source, units, clock and timezone, cursor semantics, coverage, confidence and missing-value behavior. Supply an example of each valid message plus malformed, delayed, duplicate and stale fixtures. Keep block hashes and heights together. State how to handle a reorganization at the same height. Distinguish zero from missing, requested gas from executed gas, pending observations from forecasts and a count from a list of known IDs.

| Combination | Correct behavior | Regression check |
| --- | --- | --- |
| Pool + head from different servers | Verify chain and head continuity. Reconcile confirmations and consumed nonces. Reject incompatible cursors and resync. | Deliver a delayed pending snapshot after its transactions confirm. No passengers return to the street. |
| Custom provider + shared explorer | Keep origin, timestamp and coverage visible. Show an unavailable state or blocks only on loss. | Disconnect mid-delta, change sources and reconnect. No stale responses cross providers. |
| Builder + fees + seating | Consume the host forecast for the same chain, tip and policy. Preserve factual fee and capacity fields. Label alternate predictions. | Change the ranking while an inspector is open. Compare transaction IDs across the map, street and inspector. |
| Contract labels + another chain | Scope by network and address. Treat unverified names and icons as untrusted. | Use the same address on two networks, then remove the label service. Show raw identifiers when missing. |
| Game + live feed | Derive visuals from read-only observations. Keep game state local or on a separate game server. | Destroy a block and inspect the transaction list. Reset the game. Both views must agree with the same feed. |

A replacement service can bypass ordinary policy checks. If your forecast consumes a ranking policy, test nonce eligibility, replacement, Bitcoin ancestry, fee units, capacity and stable ties with and without the policy. If the policy is unsupported, document the incompatibility and use a shared exclusive resource when the authors agree on one. Never quietly pass a simulated result off as a real observation.

### Themes, renderers and interactive effects

A **theme** paints the scene. A **layer** consumes the host scene. A **lane replacement** owns rendering and must explicitly support Scene API 1 to run alongside themes and layers. The default street supports it. An alternate renderer providing `txstreet.lane@1` must omit `sceneApi` until it implements the contract. The installer detects that combination and offers a switch. The host trusts a declared `sceneApi: 1`. A full route or standalone game may intentionally have no street.

A custom lane that opts in must consume `host.skin` and forward `host.sceneMods` to the layer lifecycle. See `src/mods/layers.ts` and `src/scene.ts`. With Pixi, create `layers(scene, chain)` once, call `update(host.sceneMods, frame)` on the renderer's clock and call `dispose()` before destroying the scene. Supply the complete SceneFrame contract. Hosts with a different drawing engine need an adapter that provides equivalent behavior. Explicitly test the adapter before advertising support.

- Keep target keys stable within a pane. Coordinates are in world units, centered on each object. Provide the actual camera, scale, mirroring, motion setting and time in seconds. A target's DOM and Pixi handles may be pooled and reassigned on the next frame. Never retain ownership after a key changes.
- Return a transparent, target-local bitmap from `capture(target)` on demand. If unavailable return undefined. Avoid GPU readbacks in a frame loop. Expose `occupants` only for known transaction identities. `seat(id)` returns local x relative to the block center and y from the top. Unknown seats may use illustrative positions. Never synthesize IDs from aggregate counts.
- When an effect temporarily hides something, restore its original state on repair, loss of ownership, error and teardown. Decorative layers should be pointer-transparent. Keep menus, close controls, settings and accessibility cues available.
- Expose optional material and wreck art through `skin.damage`. A fallback must render even if that callback fails. Treat decoration colors as style, never as data.

#### Worked example · Destruction Mode

A theme can paint timber shops. Its `damage.shop` supplies wood, a warm chip palette and a wreck drawing. It has no dependency on the game. Destruction Mode uses the current rendered surface for fragments, plays temporary motion with the target's actual roster, and requests the active theme's wreck illustration. The callback receives a centered drawing context, width and height. Both mods remain useful alone.

```ts
const damage = {
  shop: {
    material: 'wood',
    chips: ['#523431', '#d5ad74'],
    wreck(g: CanvasRenderingContext2D, w: number, h: number) {
      g.fillStyle = '#523431'
      g.fillRect(-w * .36, h * .18, w * .72, h * .14)
    }
  }
} as const
// Include damage in the Skin object exported through hooks.theme.
```

With no damage art, a standard theme still supplies its visible shapes through capture. Fallback debris uses the target color and kind. DOM-only signs, unsupported custom scenery or renderers without a usable bitmap can have simplified effects. An aggregate-only block has no identified crowd to eject. This is an example of a general rule. Share object identity and capabilities, and let each consumer decide how to degrade.

### Lifecycle, cost and failure

- **Import** · Keep top-level modules inert, including disabled mods. Lazy-load heavy assets, games and workers when launched. TypeScript bundled at build time shares the app's permissions. Host lists disclose external origins.
- **Mount** · Allocate per-pane graphics locally and keep account preferences per mod. Subscribe to the shared feed once. Avoid a second connection for every panel. A provider change may remount the whole session. Reacquire service references.
- **Update** · Cache stable art and layout. Bound particles, work queues, timers and texture memory. Avoid network reads in a render loop. Check a large Bitcoin block while Ethereum updates. Compare frame times, allocations, retained graphics and request counts with a clean session on the same device.
- **Suspend** · Handle settings changes, missing optional services, feed loss, hidden tabs, theme switches and view replacement. Discard late responses from a prior chain or generation. Show the last update time for cached values.
- **Dispose** · Undo every temporary mutation. Abort network work and workers, close audio, remove global elements and listeners, revoke URLs and release GPU resources. Make cleanup idempotent. Namespace large data and version its migrations. Never write to another mod's storage.
- **Recover** · Try `/mods?mods=off` and remove the failing mod. An import-time exception in a trusted build may require reverting that extension and rebuilding. Never require a user to clear their whole workspace.

### Compatibility report for a submission

Copy this into the review. Keep each answer short and include evidence.

```text
Mod id, release, author, attribution and source
Visible result, affected chains and unchanged behavior
Inputs and outputs, service majors, units, freshness and coverage
Required services and how to enable them
Optional services and visible fallback
Exclusive resources and combinations that cannot coexist
External origins, data sent, storage keys and migration
Tests run, devices, timings, failures and untested combinations
How to disable, recover, roll back and reproduce
```

Try A alone, B alone, A then B, B then A and a third consumer of B. Upgrade the provider to another major. Remove and restore it. Reload a saved layout with open windows, switch themes and networks during activity, and test at phone width with reduced motion. Exercise a missing feed. A green schema check only proves file structure. Record what happened to the visible result.

**Future work.** Dependency downloads, version lockfiles for whole experiences, scoped input leases and published compatibility ratings are still design topics.

## Release and compatibility

Run `npm test` and `npm run build` in v3-frontend. For relay changes, run `npm run check:relay` against a live processor. Test both installation orders with a second mod, single and split panes, reduced motion, narrow screens, disable, reload and removal. Include actual results with the submission.

Submit reviewed extension folders to [v3-mods](https://github.com/txstreet/v3-mods) with source, author credit, permissions, screenshots and tests. Run `node check.mjs` in that repository to check the folder layout and featured list. Its SDK snapshot is for reference. Test bundled extensions in the frontend.

### From a fork to a featured mod

1. Pick one feature with a clear boundary. Retain the project author and set manifest.website to its existing site. Keep the existing site live through migration.
2. Build in a separate branch. Add tests for the new behavior, ordinary behavior with it disabled, and cleanup. Include a short screen capture and list remote services.
3. Submit a PR containing the self-contained extension folder and its tests. Review with `npm run mods:adopt -- ../mods/extensions/your-id`. When approved, repeat with `--reviewed` and optionally `--feature`. The command copies a new folder and refuses to replace existing extensions. Use a reviewed diff for updates. Never copy unreviewed code into a running development server.
4. Run npm test, npm run build and npm run check:relay when applicable. Use Mods → Installed and Settings to verify switching. A release can feature an extension by including its ID in the frontend's extensions/featured.json. Keep the default install opt-in until the behavior is independently approved.

## Frontend development

Use an existing mod hook first. Keep a missing capability small, typed and tested. Explicitly requested built-in changes can use the core paths below. Keep the recovery page accessible.

- Use the mod decoration hook for rings, tint, scale or labels. Later contributions override earlier properties.
- For new drawing primitives, extend Feature in `src/features.ts` and the drawing in `src/scene.ts`. For live data changes keep `src/model.mjs` and `../v3-processor/main.go` consistent. Distinguish real data from fixtures.
- Run `npm test` and `npm run build`. For relay changes also run `go test ./...` inside v3-processor and `npm run check:relay` against the running server. Check live block updates with an inspector open, pending loss and recovery, dragging, resizing, dual desktop and phone selectors. Report the changes and a short prompt to try.

### Live renderer

Use src/passengerV3.mjs for current shared character geometry and retain earlier editions for compatibility. Keep front, profile, backpack and tiny-seat picking consistent. Do not edit the v1 compatibility test to change current art. Test the scarf and backpack mapping in tests/passengerV2.mjs. Change project selection in src/market.mjs and artwork in src/storefront.ts. Keep frontY, the sign overlay, street entrance and transaction path aligned in both pane directions. Create textures outside frame loops and cap caches. Do not attach guessed metadata to aggregate estimates.

## Relay protocol

**Street Lab HTTP protocol · street-lab/1**

This is the implemented browser–relay contract. A backend can use any language, database or upstream feed. The browser needs HTTP GET and JSON only.

### Mod integrations

The built-in ETH, BTC and LTC profile below remains unchanged. Browser and bundled mods can add [native coins](https://github.com/txstreet/v3-frontend/blob/main/AGENTS.md#native-coins) with `manifest.network` and `hooks.fetchStreet`. The hook adapts a public API or relay into a StreetSnapshot for the native renderer. [Ethereum providers](https://github.com/txstreet/v3-frontend/blob/main/AGENTS.md#networks-and-providers) use a separate pool contract. Ethereum wire IDs are scoped to the local mod id before reducing packets, so equal provider names do not combine inventories. Remote providers use credential-free browser requests. Cross-origin relays must allow the public frontend origin. Extensions can also provide custom transports and service replacements.

### Try an alternative relay

```sh
npm run check:relay -- http://127.0.0.1:8080
TXSTREET_RELAY=http://127.0.0.1:8080 npm run dev
```

In production, proxy the browser's `/relay/*` to the backend root and remove the prefix. Keep credentials, provider URLs and subscription management on the server. Register a source in the relay to add it to the Ethereum picker. To combine independent services, route each component through the same proxy and publish one capabilities document. The UI currently selects one Ethereum pool at a time.

The check reads discovery, each advertised head and each pool twice through the browser reducer. It tests live interoperability at that moment. It cannot establish completeness against a global pool, uptime, or every optional path. Run `npm test` for offline reducer fixtures and `cd relay && go test ./...` for the reference adapters.

### Discovery

`GET /capabilities` returns the following shape. This example advertises a custom Ethereum provider.

```json
{
  "profile": "street-lab/1",
  "networks": ["eth", "btc", "ltc"],
  "modules": ["blocks", "pool", "pool-deltas", "statistics", "registry"],
  "blockSources": {"eth":"My node","btc":"mempool.space","ltc":"Litecoin Space"},
  "poolSources": {"eth":[{"id":"my-node","name":"My node","pollMs":1500}]}
}
```

- Network aliases are Ethereum mainnet (chain ID 1), Bitcoin mainnet and Litecoin mainnet. The reference UI has these three fixed streets. For a partial backend use a proxy for unsupported streets or return an unavailable response. The UI can request optional endpoints independently.
- Source IDs are unique within a chain, 1–40 lowercase letters, digits or hyphens. Names are plain text, 1–50 characters. The browser waits an integer 1000–60000 ms after each successful poll. The first source is the default. A saved preference wins if still available. An empty Ethereum list means blocks only.
- Additional response fields and modules are allowed. Preserve existing field meaning and units. Breaking changes require a new profile. Incompatible discovery disables Ethereum pending and triggers retries. The reference relay's scenario module is for tests only.
- Use JSON, UTF-8, HTTP 200 for success and Cache-Control no-store for changing heads and pools. Return 400 for unknown source IDs and 503 for unavailable or incomplete inventory. A valid empty snapshot has total zero. Never substitute sampled data or silently switch sources.

### Pending component

`GET /pool/eth?source=my-node&since=0` requests a full inventory. The reference relay defaults to the combined TxStreet Pool (wire ID `publicnode`) if source is omitted. Always echo the selected ID in the Ethereum packet. The following synthetic example shows a single pending transaction.

```json
{
  "source":"my-node","at":1800000000000,"snapshotAt":1800000000000,
  "stream":false,"queued":2,"total":1,
  "pending":[{
    "id":"0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "from":"0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    "to":"0xcccccccccccccccccccccccccccccccccccccccc",
    "nonce":3,"accountNonce":3,"gas":21000,"amount":"1000000000000000000",
    "fee":1.5,"cap":2.0,"priority":0.2,"size":1,"selector":"empty"
  }]
}
```

- By default the inventory covers all accepted pending candidates observed by that provider, with one current candidate per sender and nonce. Queued transactions are counted separately. Fee eligibility and bus assignments are frontend estimates. Keep underpriced pending rows searchable. Never infer confirmation from removal.
- On ETH, optional `headId` is the hash of the confirmed block against which the provider has reconciled membership. The reference reader requests that head on change, before rendering the associated removals. It still validates block data separately. Include the current hash on snapshots and deltas, including a head change without a membership change. The reference relay serves ETH WebSocket requests at least 400 ms apart and HTTP clients use the advertised poll interval.
- On ETH, optional `accountNonce` is the next nonce supported by confirmed account state. Zero is meaningful. A pending nonce below this value is invalid. On advancement, remove consumed IDs **and** upsert every surviving row for the sender with the updated value. Keep this field consistent across the sender. A gap can leave a row waiting and searchable, but it cannot be projected ahead of its missing predecessor. A confirmed nonce alone cannot tell which competing hash was included.
- Optional limited sources declare `coverageLimit` on every packet. `total` is the number of published candidates within this limit. Do not extrapolate a full network count or interpret queued as measured. `checking` counts candidates awaiting account checks outside that inventory. `streamOnly` means the baseline was unusable and coverage comes from observed arrivals. Pending rows with `rounded:true` carry a rounded estimate in base units. Use an independent lookup for exact amounts.
- The reference source `txcity` is an explicitly limited ETH adapter. Its count is capped at 3,000. The standalone list stays separate. An opt-in processor advertising txcity-early can also merge validated live events with rounded values into the main feed. It uses Socket.IO events over Engine.IO 4, the ETH-transactions room and the v2 pending list. Snapshot age is estimated from the newest transaction timestamp. A stale or absent baseline falls back to live arrivals. A disconnect requires a fresh session.
- Scope cursors to a network and source. `at` is a positive safe integer based on Unix milliseconds, increasing on changes. `snapshotAt` records the baseline in milliseconds. `stream` describes a connected upstream stream. Snapshot providers omit it or send false. `total` counts distinct pending IDs after all edits. Empty lists can be omitted.
- The next poll sends `since=<at>`. Return 304 with no body if unchanged. A fresh full snapshot without base is always valid. Snapshot-only servers need no edit log. If a cursor is unknown, expired or from before a restart, send a fresh full snapshot.
- A delta carries the exact prior cursor in `base`, a greater `at`, and current metadata. Delete `removed` IDs, then upsert `pending` rows. Send both changes for a replacement. This example removes the previous row.

```json
{"source":"my-node","base":1800000000000,"at":1800000001500,"snapshotAt":1800000000000,"stream":true,"queued":2,"total":0,"removed":["0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"]}
```

- On a source switch, abort the old poll, drop the raw inventory and start at zero. Invalid source, cursor, count or feed loss clears pending until a full refresh. Keep the raw provider inventory separate from the displayed copy that excludes recently mined IDs. An inspector can retain a labeled snapshot for comparison.
- `GET /pool/btc?since=0` and `/pool/ltc?since=0` use the same envelope without a source. Include every pending txid in `ids` on full snapshots. Send additions on deltas and retire IDs with `removed`. A delta's `outside` clears details while retaining membership. A missing row alone does not establish confirmation.
- **Bitcoin** sends `detailed`, the number of IDs with fee and size data after applying all edits. Zero is valid. Include those rows in `pending` on the initial snapshot and only changed rows on a delta. Each row has a unique lowercase 64-digit hex `id`, nonnegative `fee` in sat/vB, positive `vsize` in vB (weight divided by four), `amount` and `size` as below. Include `parents` as an array of pending input txids when known. Omission means dependency data may be unavailable. Keep the row when its predicted position changes.
- TxStreet builds Bitcoin candidates locally and ignores provider block boundaries and row order. Known ancestors compete with the child at the combined fee rate. A pending parent without details defers the child. If a parent is already assigned, recalculate the remaining package fee and keep the child in the same or a later block. Each block reserves 8,000 weight units for overhead. ID-only rows remain searchable. Legacy `projected` can supply the detail count during migration.
- **Litecoin** supplies ordered `blocks` capacity estimates with `nTx`, `blockVSize` in vB and `medianFee` in lit/vB. Counts alone do not establish assignments.

### Blocks and transaction rows

`GET /blocks/{chain}` returns the latest complete block. Support If-None-Match with the quoted block ID as ETag and return 304 for a match. Allow same-height replacements. Consumers can skip heights and must check parent linkage before comparing a forecast.

Live ETH blocks may include `receiptSource` (`puddle`, `publicnode`, or `unavailable`). This describes execution data only. Block membership comes from the canonical RPC block. Never infer execution success from inclusion alone.

For the initial `GET /blocks/eth?gasHistory=1` request, a relay may also return `gasHistory`. Send at most 11 preceding linked blocks, newest first, each with `id`, `parent`, `height` and `rows`. Each row contains the gas limit `gas`, receipt gas `used` and optional `to` and `selector`. Use an empty array if receipts are unavailable. The client uses these fields only for gas estimates. They cannot establish transaction membership. Omit the entire field when unsupported. No extra upstream requests are required.

| Fields | Representation |
| --- | --- |
| id, parent, height, timestamp, producer, rows | Block hash, parent hash, integer height, Unix seconds, miner or pool string, complete array of unique transaction rows in inclusion order, with the coinbase first on BTC and LTC |
| used, limit, baseFee | ETH gas used, gas limit and base fee in gwei. BTC/LTC use weight units and omit baseFee |
| Row id, fee, size, amount | Lowercase hash (64 hex digits plus 0x for ETH), numeric fee rate, visual size 1–5, nonnegative decimal integer string in wei, satoshis or litoshis |
| ETH from, to, nonce, gas | Lowercase sender and recipient, integer nonce (omitted means zero), gas limit. Omit to for contract creation |
| ETH fee, cap, priority, selector | Gas price in gwei, optional maximum and priority rates in gwei, optional 4-byte hex selector or empty string marker `"empty"` |
| ETH used, execution | Optional receipt gas used and Success or Reverted. Omit unknown results |
| BTC/LTC vsize, fee | Virtual bytes and sat/vB or lit/vB. Output sum can include change |
| paid, seen | Optional exact fee as a decimal integer string in base units and first observed Unix seconds |

### Independent components

- Optional `market` module, `GET /market` returns an object keyed by chain. Each entry contains current_price in USD, last_updated (RFC3339) and optional circulating_supply in coins, market_cap and total_volume (24h) in USD. The reference relay requests CoinGecko at most once every two minutes across all streets, omits quotes older than 15 minutes and returns 503 when none are available.
- `GET /stats/{chain}` returns numeric at (Unix ms), pending, queued and rate (gwei or native base units per virtual byte). UTXO estimates may include halfHour, hour and vsize (virtual bytes). Block responses may include bytes and UTXO mining difficulty. The selected pool supplies its own count independently of fee statistics.
- `GET /btc/tx/{id}` and `/ltc/tx/{id}` return txid, fee in base units, weight, status.confirmed, status.block_height, vin and vout. A vin entry has a nullable prevout. Outputs carry value and optional scriptpubkey_address.
- `GET /registry/1` returns version 1, chainId 1, updatedAt in milliseconds and entries keyed by lowercase address with name, category, source and optional house. Labels are annotations and never determine inclusion.
- New features can advertise another module and optional endpoint. Keep block, pool and visual state independent. Unknown data should leave existing explorer features usable.

### Prompt for a backend fork

> Read the relay protocol in AGENTS.md, src/protocol.mjs and tests/protocol.mjs. Implement street-lab/1 for my data source. Advertise its stable ID and display name. Start with complete snapshots, preserve exact amounts and separate pending from queued. Return 503 on partial data. Test a replacement, an unseen inclusion, a source switch and outage recovery. Run npm run check:relay against the new server. Keep existing renderers unchanged and report coverage limits.

### Transaction details and activity

The transactions module supports opening IDs outside the current inventory. `GET /eth/tx/{id}?source=publicnode` returns a single Ethereum row plus source. An included transaction adds height, blockHash and optional one-based position, timestamp (Unix seconds), contract (created address) and receipt fields. The reference relay tries PublicNode if the selected Tatum lookup is unavailable. The returned source identifies the respondent. BTC and LTC use the UTXO detail response above, with status.block_hash and status.block_time when available. Respond with an error if the provider cannot find an ID. A failed lookup does not establish eviction.

Bitcoin rows can supply an optional activity value of inscription, op-return or taproot. This adapter uses [mempool transaction flags](https://github.com/mempool/mempool/blob/master/backend/src/mempool.interfaces.ts) from block summaries and [projected rows](https://github.com/mempool/mempool/blob/master/backend/src/api/mempool-blocks.ts), in that precedence order when flags overlap. Each describes a transaction pattern. None identifies an originating wallet. Leave unclassified rows unassigned.

### Search and history

The search module exposes read-only lookups. Requests never advance the observed head, change a projection or add historical rows to the live feed.

| GET endpoint | Contract |
| --- | --- |
| /search/{chain}/{hash} | Returns chain, canonical id and kind equal to tx, block or unknown. An optional source=tatum selects the first Ethereum lookup. The relay can try its default source. Unknown is inconclusive. |
| /blocks/{chain}/{key} | Key is a canonical decimal height in the uint32 range or a full hash. Returns the complete block shape above. Reject a different height or hash, invalid limits, duplicate transaction IDs and partial rosters. |
| /address/{chain}/{address} | Returns address and native balance as a decimal integer string in wei, satoshis or litoshis. Ethereum may include numeric nonce. BTC and LTC may include confirmed and pending transaction counts and up to 25 recent entries with id, optional transaction fee paid (base unit integer string), and optional confirmed height, blockHash and timestamp (Unix seconds). Omitted history is unknown. |

Ethereum IDs include the 0x prefix. Bitcoin and Litecoin use bare hex. Preserve Base58 case. Address format checks only select candidate networks. The provider must resolve the address. A malformed request returns HTTP 400 and unavailable details return 502. Explicit searches can reach an upstream service. Keep partial text local.

### Registry extensions

A registry entry may include logoURI. Use a restricted HTTPS image host list and a local fallback. Never execute metadata as markup. Discovery of observed-projects enables GET /registry/1/observed?since=0 with the registry envelope. The reference adapter returns up to 512 entries. Pass updatedAt back unchanged as the next since cursor. A 304 means unchanged. Merge updates by address. A lower revision indicates a reset. Prefer curated records over observed labels. Metadata is advisory and changes independently of chain status.

### Explorer extensions to street-lab/1

Every module is additive. A relay may omit unsupported fields. Missing receipts, events or history do not establish that no activity occurred. The browser uses the same display components in the desktop and standalone pages. Share links use /{chain}/{tx|address|block}/{identifier} with the full canonical address or hash. Share links omit workspace state, source choices and observation times.

| Module | Read contract |
| --- | --- |
| head | GET /head/{chain} returns the latest observed block id, height and timestamp in seconds using the same cache as /blocks. An optional address on /head/eth?address=0x… adds blocks (up to 12 contiguous observed heads), recent (id, optional height, from, to, amount in wei, optional selector, and optional confirmed fields execution, blockHash, timestamp in Unix seconds and paid in wei as an integer string), events (id, height, log), truncated and optional pool. Missing height means observed pending. Only an already active PublicNode stream contributes pending rows. A gap or parent mismatch resets the window. Truncation limits matching logs to 100 or 256 KiB of encoded log data. |
| receipts | GET /eth/tx/{hash} may include type, chainId, input, effectiveGasPrice, baseFeePerGas, blobGasPrice, blobGasUsed, blobVersionedHashes, authorizationList (address, nonce, chainId) and logs (address, topics, data, logIndex). These retain RPC hex encoding. Prices are wei per gas unit. The existing paid field covers execution only. Add blob cost separately. Emit logs only when the receipt matches both transaction and block. Empty logs and missing logs have different meanings. |
| receipts | Confirmed ETH rows optionally carry positive counts for transfers (transfer-like logs), operations (user operation logs), blobs (versioned hashes) and authorizations (submitted tuples). Counts can overlap. A batch counts once. Treat log shapes as evidence from the emitter, not proof of identity, successful delegation or issuer legitimacy. Registry decimals are optional integers from 0 to 255. |
| search | GET /address/eth/{address}?code=1 adds optional codeBytes and delegate from the latest code. BTC and LTC responses may include received and spent as decimal integer strings, unspent as a confirmed output count, pendingDelta and per-row delta as signed decimal integer strings in satoshis or litoshis. Omit delta on incomplete input data. |
| outspends | BTC/LTC transaction responses can include version, locktime, size (bytes), vin txid, vout index, sequence, is_coinbase and scriptpubkey_type on outputs. GET /{chain}/outspends/{txid} returns an array aligned to output indices with spent, and txid and vin where available. A status is an observation and can change. |
| utxos | GET /{chain}/utxos/{address} returns the Esplora output array with txid, vout, integer value and status.confirmed plus optional status.block_height. The provider may restrict large addresses. |
| eth-history | GET /history/eth/{address}/{kind}?page=1 supports transactions, internal, tokens and nfts. Pages 1–100 have at most 25 newest-first rows. Fields are strings named hash, blockNumber, timeStamp, from, to, value, contractAddress, tokenSymbol, tokenDecimal, tokenID and isError. Unavailable fields are empty strings. tokenID is an ERC-721 ID. Internal calls and token transfers may share a hash. A changing head can shift page boundaries. |

The reference adapter advertises eth-history only with ETHERSCAN_API_KEY in the relay environment. Requests are restricted to Ethereum mainnet, four account actions and one uncached lookup per second per process. It keeps up to 256 pages for 60 seconds. 404 indicates disabled history, 429 indicates throttling and 502 indicates unavailable or malformed upstream data. A live deployment needs its own quota policy. The optional provider receives queried addresses. Keep provider credentials out of clients, logs and error payloads.

Visible transaction details refresh every 12 seconds pending on ETH, 30 seconds pending elsewhere and 120 seconds once included. Latest height is independent. Address details refresh every 30 or 60 seconds. Recent ETH observations refresh every 12 seconds, indexed pages every 75 seconds and output data every minute. Hidden tabs and minimized inspectors suspend these detail timers. A hash-selected block remains fixed while the street advances.

### Rollup checkpoints

The optional `rollups` module supports `GET /rollup/{chain}/{tag}`. Network IDs are `arb` for Arbitrum One and `base` for Base. Each of `latest`, `safe` and `finalized` returns an independent L2 block with its ordered transaction rows, or HTTP 503 on failure. The reference relay uses the provider's eth_getBlockByNumber tag and caches these independently for 1, 12 and 30 seconds respectively. ETags identify block hashes. Requests with a matching If-None-Match can return 304. No pending inventory or intermediate history is implied.

All heights and timestamps describe L2 blocks. Safe and finalized refer to the node's view of Ethereum settlement. Neither tag supplies an Ethereum inclusion block number or a withdrawal readiness guarantee. Amounts are in wei, gas prices in gwei. Receipt data and L1 fees are omitted. Avoid treating gas limits as actual fees or a universal capacity measure. See [Arbitrum finality](https://docs.arbitrum.io/build-decentralized-apps/troubleshooting-building) and [Base derivation](https://docs.base.org/base-chain/specs/protocol/consensus/derivation).

#### Optional Ethereum pool comparison

The optional `pool-comparison` module exposes `GET /pool/eth/compare` while the PublicNode stream is active. It returns local pending count `local` at `at`, snapshot counts `public` and `tatum` at `publicAt` and `tatumAt`, and intersections with local hashes `publicShared` and `tatumShared`. Timestamps are Unix milliseconds. Missing `tatumAt` means unavailable. Ignore Tatum counts in that case. `conflicts` counts Tatum-only hashes with a competing local sender/nonce. A 503 means the local stream is unavailable. Queued transactions are excluded. Comparisons do not import Tatum rows.

The Ethereum picker offers TxStreet Pool and TxCity. A saved standalone Tatum preference falls back to the first advertised source, TxStreet Pool. The reference relay retains the wire ID `publicnode` for TxStreet Pool. Its shared inventory reconciles PublicNode notifications and available PublicNode and Tatum pending snapshots on startup and about every five and two minutes respectively. Queued counts come from the primary snapshot when available and otherwise the secondary. The relay preserves first observation in `seen` (Unix seconds), prefers higher fee caps then priority caps for competing nonces, and expires unobserved entries on refresh after 15 minutes. This estimate may retain dropped transactions or miss private transactions. While disconnected, the relay refreshes the observed inventory from available snapshots with `stream: false`.

## Direction under discussion

A future **experience** could bundle a street layout, pinned mod versions, preferences, author credits and a preview. Opening its link should show the changes, ask before connecting to new hosts, run in a temporary profile and offer **Keep**, **Remix** or **Leave**. Separate published revisions from drafts so a working link remains reproducible. This proposal does not add fields to API 1. Current links do not load a collection, install code or host multiplayer sessions.

## Processor v3 extensions

Use the same API root as the existing street-lab/1 endpoints. Single-server installs prefix these paths with /relay. See README for installation and recovery. The optional capabilities are additive. Keep custom, TxCity and official histories separate.

- `series` exposes GET /series/{eth|btc|ltc}?range=15m (also 1h, 24h, 7d, 30d, 1y). It returns at most 301 ascending {at, values} samples. The timestamp is Unix milliseconds. Values are numeric by Network.svelte metric ID. Missing metrics are unavailable. The last reading per time bucket is returned. Never fill gaps with zeros.
- `pool-websocket` exposes /stream/eth for the standard pool and /stream/btc. Send the previous packet timestamp as decimal text or 0 for a snapshot. Each request gets one JSON pool packet or null for unchanged. Keep one request in flight. Check base before applying a delta and request 0 after mismatch. Resume via the HTTP pool endpoint on failure. Litecoin and third-party sources retain HTTP.
- GET /processor/health returns recorder freshness and per-chain observation time, head and pool availability. HTTP 503 indicates missing or stale recorder samples. Check the flags separately for upstream outages.
- Keep raw arrivals separate from validated transactions. Test restarts and unavailable providers. Never restore a pending list as authoritative or label absence as confirmation. Run go test -race ./... inside relay, then npm test and npm run build from street-lab.

## SDK reference
src/mods/sdk.ts
```ts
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

```