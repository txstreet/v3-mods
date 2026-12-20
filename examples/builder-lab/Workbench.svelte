<script lang="ts">
  import type { SlotProps } from '../../src/mods/sdk'
  import { short, unit, rate } from '../../src/live'
  import { isRollup } from '../../src/features'
  import ModSettings from '../../src/mods/ModSettings.svelte'
  let { host, prefs }: SlotProps = $props()
</script>

<div class="work">
  <b>Block building experiment</b>
  <ModSettings id="builder-lab" />
  <p>
    First five transactions in the next forecast. Fees shown are the provider’s rates. Only the
    prediction changes.
  </p>
  {#each host?.visible ?? [] as chain}
    {#if !isRollup(chain) && host}
      {const street = $derived(host.streets[chain])}
      {const bus = $derived(street?.projections[0])}
      <div class="label">
        <b>{chain.toUpperCase()} · {prefs.strategy}</b><span>
          {bus?.count.toLocaleString() ?? '—'} txs
        </span>
      </div>
      {#each bus?.ids?.slice(0, 5) ?? [] as id, i}
        {const row = $derived(street?.seats.rows.get(id))}
        <button onclick={() => host?.inspect(chain, id)}>
          <span>{i + 1}</span><strong>{short(id)}</strong><span>
            {row ? rate(row.fee) : '—'}
            {unit(chain)}
          </span>
        </button>
      {:else}<p>
          {chain === 'ltc'
            ? 'Aggregate data has no individual order.'
            : 'Waiting for priced transactions.'}
        </p>{/each}
    {/if}
  {/each}
</div>

<style>
  .work {
    padding: 16px;
    height: 100%;
    overflow: auto;
    font-size: 14px;
  }
  p {
    font-size: 13px;
    color: var(--muted);
  }
  .label,
  button {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    font-size: 12px;
    align-items: center;
  }
  .label {
    margin-top: 18px;
    padding: 8px;
    background: var(--subtle);
    border-radius: 6px;
  }
  button {
    width: 100%;
    border-bottom: 1px solid var(--rule);
    padding: 12px 4px;
    background: transparent;
    border-radius: 0;
    text-align: left;
  }
  button:hover {
    background: var(--selected);
  }
  strong {
    margin-right: auto;
    color: var(--link);
    font-family: monospace;
  }
  span {
    color: var(--muted);
  }
</style>
