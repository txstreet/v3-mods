<script lang="ts">
  import { onDestroy } from 'svelte'
  import { armed, action, stop, repair, tally } from './state'
  onDestroy(stop)
  function key(e: KeyboardEvent) {
    if (!$armed || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
      return
    if (e.key === 'Escape') {
      e.preventDefault()
      stop()
    }
  }
</script>

<svelte:window onkeydowncapture={key} />
{#if $armed}
  <div class="tray" role="group" aria-label="Destruction tools">
    <div class="help">
      <b>{$tally.hits} hits · best ×{$tally.best}</b>
      <span>
        {$action === 'Laser'
          ? 'Drag edge to edge to slice'
          : $action === 'Repair'
            ? 'Tap damage to rebuild'
            : $action === 'Chain'
              ? 'Tap to start a chain reaction'
              : 'Tap to blast · hold for a wider burst'}
      </span>
    </div>
    <div class="choices">
      {#each ['Burst', 'Chain', 'Laser', 'Repair'] as name}
        <button
          aria-pressed={$action === name}
          onclick={() => action.set(name as 'Burst' | 'Chain' | 'Laser' | 'Repair')}
        >
          {name}
        </button>
      {/each}
      <button class="fix" onclick={repair}>Reset</button>
      <button aria-label="Exit destruction mode" title="Exit and repair all" onclick={stop}>
        ×
      </button>
    </div>
  </div>
{/if}

<style>
  .tray {
    position: fixed;
    bottom: calc(54px + env(safe-area-inset-bottom));
    left: 50%;
    transform: translateX(-50%);
    z-index: 6;
    width: max-content;
    max-width: calc(100% - 10px);
    background: #142232f7;
    color: #ecf2f7;
    border: 1px solid #506072;
    box-shadow: 0 5px 24px #0005;
    padding: 9px 11px 10px;
    border-radius: 15px;
    pointer-events: auto;
  }
  .help,
  .choices {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }
  .help {
    font: 12px/1.4 system-ui;
    margin: 0 3px 7px;
    color: #c0d1e0;
  }
  b {
    color: #ffcf78;
    white-space: nowrap;
  }
  button {
    font-size: 13px;
    padding: 8px 14px;
    background: #28384b;
    color: white;
  }
  button:hover {
    background: #425971;
  }
  button[aria-pressed='true'] {
    color: #39220d;
    background: #ffbf65;
  }
  .fix {
    color: #95e8cd;
  }
  @media (max-width: 520px) {
    button {
      padding: 8px 7px;
      font-size: 12px;
    }
    .tray {
      padding: 7px;
    }
    .help {
      font-size: 11px;
      flex-wrap: wrap;
    }
    .choices {
      gap: 3px;
    }
  }
</style>
