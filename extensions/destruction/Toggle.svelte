<script lang="ts">
  import { armed, stop } from './state'
</script>

<button
  title="Destruction mode"
  aria-label="Destruction mode"
  aria-pressed={$armed}
  onclick={() => {
    if ($armed) stop()
    else armed.set(true)
  }}
>
  <svg
    width="19"
    height="19"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-linejoin="round"
    stroke-width="1.8"
    aria-hidden="true"
  >
    <path d="m10 2 4 6 7-4-3 8 5 3-8 1-1 6-5-6-7 2 4-7-4-5 7 2z" />
  </svg><span>{$armed ? 'Stop' : 'Blast'}</span>
</button>

<style>
  button {
    color: var(--warn);
    background: var(--warn-bg);
  }
  button[aria-pressed='true'] {
    background: #ffc465;
    color: #392410;
  }
  @media (max-width: 960px) {
    span {
      display: none;
    }
  }
</style>
