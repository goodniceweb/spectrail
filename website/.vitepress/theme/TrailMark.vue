<script setup>
// A painted trail mark: white, colour, white. Each module has its own colour.
defineProps({ trail: { type: String, required: true }, painted: { type: Boolean, default: true } });
</script>

<template>
  <span class="trail-mark" :class="[`trail-${trail}`, { painted }]" aria-hidden="true">
    <svg v-if="painted" viewBox="0 0 12 8"><path d="M2.5 4.2 5 6.4 9.5 1.6" /></svg>
  </span>
</template>

<style scoped>
.trail-mark {
  display: inline-grid;
  place-items: center;
  flex: none;
  width: 30px;
  height: 27px;
  border: 2px solid var(--site-ink);
  border-radius: 3px;
  background: var(--vp-c-bg);
}
.trail-mark.painted {
  background: linear-gradient(#fff 0 25%, var(--trail) 25% 75%, #fff 75%);
}
svg { width: 13px; fill: none; stroke: var(--trail-tick); stroke-width: 1.8; }
</style>
