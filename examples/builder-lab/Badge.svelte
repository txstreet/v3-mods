<script lang="ts">
  import type { SlotProps } from '../../src/mods/sdk'
  let { host }: SlotProps = $props()
</script>

<button
  aria-label="Open Builder Lab"
  title="Experimental block ordering · Builder Lab"
  onclick={() => host?.open('builder-lab')}
>
  <svg
    aria-hidden="true"
    width="17"
    height="17"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linejoin="round"
  >
    <path d="M7 3h10M9 3v7L3 20h18l-6-10V3M7 14h10" />
  </svg><span>Builder Lab</span>
</button>

<style>
  button {
    color: var(--warn);
    background: var(--warn-bg);
  }
  @media (max-width: 950px) {
    span {
      display: none;
    }
  }
</style>
