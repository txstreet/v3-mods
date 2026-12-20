import Workbench from './Workbench.svelte'
import Badge from './Badge.svelte'
import { defineMod } from '../../src/mods/sdk'

// A deliberately different scenario for comparing projection policies.
// The host keeps nonce, base-fee, parent and capacity checks in charge.
export default defineMod({
  manifest: {
    api: 1,
    id: 'builder-lab',
    name: 'Builder Lab',
    author: 'TxStreet',
    version: '1.0.0',
    description:
      'Experiment with block ordering. Favor larger total tips or compact transactions and see the queue and block maps change. Forecasts only.',
  },
  settings: {
    strategy: {
      label: 'Queue strategy',
      initial: 'Total reward',
      choices: ['Total reward', 'Compact first', 'Standard'],
    },
    reserve: { label: 'Use full ETH gas limits', initial: false },
  },
  hooks: {
    toolbar: Badge,
    tool: Workbench,
    rank(row, chain, bid, _base, prefs) {
      const weight = chain === 'eth' ? (row.estimatedGas ?? row.gas) : row.vsize
      if (!weight || prefs.strategy === 'Standard') return bid
      return prefs.strategy === 'Total reward' ? bid * weight : bid / Math.sqrt(weight)
    },
    estimateGas(row, _history, prefs) {
      return (prefs.reserve ? row.gas : row.estimatedGas) ?? NaN
    },
  },
})
