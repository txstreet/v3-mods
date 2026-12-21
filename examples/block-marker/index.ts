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
