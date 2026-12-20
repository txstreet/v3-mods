<script lang="ts">
  import type { SlotProps } from '../../src/mods/sdk'
  let { prefs }: SlotProps = $props()
</script>

<svg viewBox="0 0 480 258" role="img" aria-label="Cut paper city with a cartoon shock wave">
  <path fill="#39465c" d="M0 0h480v258H0z" />
  {#each Array(10) as _, i}
    <g transform={'translate(' + (i * 53 - 16) + ' ' + (52 + ((i * 47) % 77)) + ')'}>
      <path d="M0 5h44v140H0zM7 0h31v5H7z" fill="#26374c" />
      {#each Array(12) as _, j}<rect
          x={7 + (j % 3) * 11}
          y={14 + Math.floor(j / 3) * 19}
          width="7"
          height="11"
          fill={(i * 6 + j) % 4 ? '#455871' : '#f4ae66'}
        />{/each}
    </g>
  {/each}
  <path d="M0 188h480v70H0z" fill="#192d3a" />
  <ellipse cx="231" cy="192" rx="188" ry="28" fill="none" stroke="#ffbc62" stroke-width="4" />
  {#if prefs.smoke}
    {#each Array(12) as _, i}
      <circle
        cx={125 + i * 21}
        cy={129 + Math.sin(i * 1.9) * 29}
        r={49 - (i % 4) * 7}
        fill={i % 2 ? '#715368' : '#594859'}
      />
    {/each}
  {/if}
  <path fill="#ec5331" d="M94 105l81 15-51-86 101 81 36-108 18 86 102-46-75 88 104-3-119 59H152z" />
  <path fill="#ffa633" d="M158 141l51 7-32-64 67 52 22-79 9 71 59-49-41 75 50-1-65 43H192z" />
  <path fill="#fff2a7" d="M202 185l30-12-7-28 30 20 23-27-6 32 29 11-36 15h-30z" />
  {#each Array(28) as _, i}
    <rect
      x={24 + ((17 * i) % 437)}
      y={15 + ((i * 57) % 168)}
      width={4 + (i % 6) * 2}
      height={4 + (i % 8)}
      style="transform-box:fill-box;transform-origin:center"
      style:transform={'rotate(' + i * 21 + 'deg)'}
      fill={['#ffc676', '#ed8652', '#91b3c5', '#273747'][i % 4]}
    />
  {/each}
</svg>

<style>
  svg {
    display: block;
    border-radius: 10px;
    width: 100%;
  }
</style>
