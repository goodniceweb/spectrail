<script setup>
import { ref } from 'vue';

const props = defineProps({ command: { type: String, required: true } });
const label = ref('Copy');

async function copy() {
  try {
    await navigator.clipboard.writeText(props.command);
    label.value = 'Copied';
  } catch {
    label.value = 'Select and copy';
  }
  setTimeout(() => { label.value = 'Copy'; }, 2000);
}
</script>

<template>
  <div class="command">
    <code>{{ command }}</code>
    <button type="button" :aria-label="`Copy ${command}`" @click="copy"><span aria-live="polite">{{ label }}</span></button>
  </div>
</template>

<style scoped>
.command {
  display: inline-flex;
  max-width: 100%;
  border: 2px solid var(--site-ink);
  border-radius: 6px;
  background: var(--vp-c-bg);
}
code { padding: 12px 18px; font: 600 17px/1.3 var(--vp-font-family-mono); white-space: nowrap; }
button { padding: 0 16px; border-left: 2px solid var(--site-ink); font-weight: 650; }
button:hover { background: var(--site-moss); }
@media (max-width: 420px) { code { padding: 12px; font-size: 15px; } button { padding: 0 12px; } }
</style>
