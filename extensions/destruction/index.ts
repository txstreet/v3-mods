import { defineMod } from '../../src/mods/sdk'
import { armed, stop } from './state'
import Toggle from './Toggle.svelte'
import Hud from './Hud.svelte'
import Preview from './Preview.svelte'
import { destruction } from './scene'
export default defineMod({
  manifest: {
    api: 1,
    id: 'destruction',
    version: '1.2.0',
    name: 'Destruction Mode',
    author: 'TxStreet',
    description:
      'Turn the street into a demolition playground. Press Blast, then tap for bursts or hold and drag the laser across both streets. Rebuild at any time. Live data stays intact.',
  },
  exclusive: ['street.pointer', 'street.camera-shake', 'overlay.bottom-center'],
  settings: {
    rebuild: {
      label: 'Auto repair',
      initial: '8 seconds',
      choices: ['4 seconds', '8 seconds', '20 seconds', 'Manual'],
    },
    audio: { label: 'Sound effects', initial: false },
    smoke: { label: 'Smoke and embers', initial: true },
    shake: { label: 'Impact shake', initial: true },
  },
  play(exit) {
    armed.set(true)
    const unsubscribe = armed.subscribe((on) => {
      if (!on) exit()
    })
    return () => {
      unsubscribe()
      stop()
    }
  },
  hooks: { toolbar: Toggle, overlay: Hud, layer: destruction, preview: Preview },
})
