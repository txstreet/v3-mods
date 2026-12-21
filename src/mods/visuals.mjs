// Shared presentation controls keep overlapping mods independent.
export const nativeVisuals = /** @type {const} */ ([
  'hoverPaths',
  'hoverTooltips',
  'tileOutlines',
  'tilePortraits',
])

// One mask per pane. Mods can add to this frame's mask, never undo a peer's request.
export function visualMask() {
  const hidden = new Set()
  return {
    reset: () => hidden.clear(),
    hides: (name) => hidden.has(name),
    hideVisual: (name) => {
      if (!nativeVisuals.includes(name)) throw Error('Unknown native visual ' + name)
      hidden.add(name)
    },
    hideHoverPaths: () => {
      hidden.add('hoverPaths')
    },
  }
}
