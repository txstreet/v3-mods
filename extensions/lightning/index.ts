import { defineMod } from '../../src/mods/sdk'
import { effectLayer } from '../../src/mods/effectLayer'
import { lightningExample } from '../../src/mods/effects.mjs'

export default defineMod({
  manifest: {
    api: 1,
    id: 'lightning',
    name: 'Lightning Strike',
    version: '1.0.0',
    author: 'TxStreet',
    description:
      'Every five seconds a bolt strikes one random visible transaction across the streets. Its sprite vanishes briefly. The transaction stays in the explorer.',
  },
  hooks: { layer: effectLayer(lightningExample) },
})
