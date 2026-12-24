<script setup>
// The section stays in place while the reader scrolls, and each step improves the same page:
// raw OpenSpec first, then one module after the other. On a wide screen the parts add up.
// On a narrow one, each part takes the place of the last. A tick by hand wins over the scroll.
// It is a drawing of the dashboard: the real screenshots are on the module pages.
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { withBase } from 'vitepress';
import TrailMark from './TrailMark.vue';

const modules = [
  {
    key: 'reader', trail: 'blue', name: 'Readable specs', tab: 'Specs', link: '/modules/readable-specs',
    text: 'Browse your specs as a website, not as Markdown files. Every requirement gets a link you can share.',
  },
  {
    key: 'pen', trail: 'yellow', name: 'Designs next to specs', tab: 'Design screens', link: '/modules/designs',
    text: 'See each screen beside the requirement it belongs to, and find what is still missing. Needs a pen.dev account.',
  },
  {
    key: 'kanban', trail: 'green', name: 'Progress board', tab: 'Board', link: '/modules/progress-board',
    text: 'See every idea and change as a card. Cards move by themselves as your AI finishes tasks.',
  },
  {
    key: 'vocabulary', trail: 'red', name: 'Shared vocabulary', tab: 'Vocabulary', link: '/modules/shared-vocabulary',
    text: 'Agree on one word for each thing. Spectrail finds the words you ruled out.',
  },
];
const columns = [
  { name: 'Exploring', card: 'Shared lists' },
  { name: 'Todo', card: 'Undo delete', done: 0 },
  { name: 'In progress', card: 'Item due dates', done: 50 },
  { name: 'Testing', card: 'Rename a list', done: 100 },
  { name: 'Done', card: 'Remind once', done: 100 },
];

const STEPS = 4.5; // One for each module, and a rest at the end.
const root = ref(null);
const stage = ref(null);
const pinned = ref(true);
const position = ref(0);
const picked = reactive({});

const clamp = (n) => Math.min(1, Math.max(0, n));
// How far each module has arrived, from 0 to 1.
const arrived = computed(() => modules.map((m, i) => {
  if (m.key in picked) return Number(picked[m.key]);
  return pinned.value ? clamp((position.value - i - 0.5) / 0.4) : 1;
}));
const isOn = (i) => arrived.value[i] >= 0.5;
const tabs = computed(() => modules.filter((_, i) => isOn(i)));
// The step in focus: 0 is OpenSpec alone, 1 is the first module.
const step = computed(() => modules.filter((_, i) => position.value >= i + 0.7).length);
// `--in`: this part arrives. `--out`: the next part arrives, used on narrow screens.
const part = (i) => ({ '--in': arrived.value[i], '--out': arrived.value[i + 1] ?? 0 });

// Pinning needs some room. People who ask for less motion get the finished page.
const QUERY = '(prefers-reduced-motion: no-preference) and (min-height: 540px) and (min-width: 350px)';
let media;
let frame = 0;

function measure() {
  frame = 0;
  if (!root.value || !pinned.value) return;
  const travel = root.value.offsetHeight - stage.value.offsetHeight;
  const top = parseFloat(getComputedStyle(stage.value).top) || 0;
  position.value = clamp((top - root.value.getBoundingClientRect().top) / travel) * STEPS;
}
function onScroll() {
  frame ||= requestAnimationFrame(measure);
}
function onMedia() {
  pinned.value = media.matches;
  onScroll();
}
onMounted(() => {
  media = matchMedia(QUERY);
  media.addEventListener('change', onMedia);
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  onMedia();
});
onBeforeUnmount(() => {
  media.removeEventListener('change', onMedia);
  removeEventListener('scroll', onScroll);
  removeEventListener('resize', onScroll);
  cancelAnimationFrame(frame);
});
</script>

<template>
  <div ref="root" class="picker" :class="{ pinned }" :style="{ '--steps': STEPS }">
    <div ref="stage" class="stage">
      <fieldset>
        <legend>Pick only what you need</legend>
        <div class="trail" aria-hidden="true">
          <TrailMark v-for="(m, i) in modules" :key="m.key" :trail="m.trail" :painted="isOn(i)" />
        </div>
        <div class="captions">
          <div class="module" :class="{ current: step === 0 }">
            <p class="name">OpenSpec on its own</p>
            <div class="more"><p>Your specs are plain Markdown files. Your AI reads them well. You have to dig.</p></div>
          </div>
          <div v-for="(m, i) in modules" :key="m.key" class="module" :class="{ current: step === i + 1 }">
            <label>
              <input type="checkbox" :checked="isOn(i)" @change="picked[m.key] = $event.target.checked">
              <TrailMark :trail="m.trail" :painted="isOn(i)" />
              <span class="name">{{ m.name }}</span>
            </label>
            <div class="more">
              <p>{{ m.text }} <a :href="withBase(m.link)">More<span class="visually-hidden"> about {{ m.name }}</span></a></p>
            </div>
          </div>
        </div>
      </fieldset>

      <div class="dash" role="group" aria-label="Preview of the dashboard with your modules">
        <div class="bar">
          <strong>Todo app specs</strong>
          <span class="first-tab">Dashboard</span>
          <span v-for="m in tabs" :key="m.key" class="tab" :class="`trail-${m.trail}`">{{ m.tab }}</span>
        </div>

        <div class="body">
          <pre v-show="pinned || !isOn(0)" class="raw" :style="{ '--out': arrived[0] }" :aria-hidden="isOn(0)">### Requirement: Show open items first

The list screen SHALL show the open items above the done items.

#### Scenario: Order of items

- **GIVEN** the done item "Buy milk" and the open item "Call Ann"
- **WHEN** the list screen opens
- **THEN** "Call Ann" is above "Buy milk"</pre>

          <section v-show="pinned || isOn(0)" class="part spec trail-blue" :style="part(0)" :aria-hidden="!isOn(0)">
            <h3>Show open items first</h3>
            <p>The list screen SHALL show the open items above the done items.</p>
            <ul>
              <li><b>GIVEN</b> the done item "Buy milk" and the open item "Call Ann"</li>
              <li><b>WHEN</b> the list screen opens</li>
              <li><b>THEN</b> "Call Ann" is above "Buy milk"</li>
            </ul>
          </section>

          <section v-show="pinned || isOn(1)" class="part design trail-yellow" :style="part(1)" :aria-hidden="!isOn(1)">
            <p class="beside">Show open items first</p>
            <div class="phone" role="img" aria-label="A design of the list screen: Call Ann is open, Buy milk is done">
              <b>Groceries</b>
              <i><s class="box" />Call Ann</i>
              <i class="done"><s class="box full" />Buy milk</i>
            </div>
          </section>

          <section v-show="pinned || isOn(2)" class="part board trail-green" :style="part(2)" :aria-hidden="!isOn(2)">
            <div v-for="c in columns" :key="c.name" class="column">
              <b>{{ c.name }}</b>
              <div class="card">
                {{ c.card }}
                <span v-if="c.done !== undefined" class="progress"><span :style="{ width: `${c.done}%` }" /></span>
              </div>
            </div>
          </section>

          <section v-show="pinned || isOn(3)" class="part words trail-red" :style="part(3)" :aria-hidden="!isOn(3)">
            <p><del>checklist</del> Write <b>list</b> instead.</p>
            <p>Found in <code>todo/lists</code></p>
          </section>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.picker.pinned { height: calc(100svh - var(--vp-nav-height) + var(--steps) * 60svh); }
.stage { display: grid; grid-template-columns: minmax(300px, 5fr) 8fr; gap: 48px; align-items: center; padding-block: 48px; }
.pinned .stage { position: sticky; top: var(--vp-nav-height); height: calc(100svh - var(--vp-nav-height)); padding-block: 0; }

fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }
legend { margin-bottom: 22px; padding: 0; font-size: 34px; font-weight: 820; line-height: 1.1; letter-spacing: -.015em; }
.trail { display: none; }
.module + .module { margin-top: 14px; }
label { position: relative; display: flex; align-items: center; gap: 12px; cursor: pointer; }
input { position: absolute; opacity: 0; }
input:focus-visible + .trail-mark { outline: 3px solid var(--vp-c-brand-1); outline-offset: 3px; }
.name { font-size: 19px; font-weight: 700; line-height: 27px; }
.more { display: grid; grid-template-rows: 1fr; margin-left: 42px; }
.module:first-child .more { margin-left: 0; }
.more p { overflow: hidden; color: var(--vp-c-text-2); line-height: 1.5; }
.more a { color: var(--vp-c-brand-1); text-decoration: underline; text-underline-offset: 3px; }
.pinned .more { grid-template-rows: 0fr; transition: grid-template-rows .25s ease-out; }
.pinned .current .more, .pinned .more:focus-within { grid-template-rows: 1fr; }

.dash { border: 2px solid var(--site-ink); border-radius: 8px; background: var(--vp-c-bg); overflow: hidden; }
.bar { display: flex; flex-wrap: wrap; gap: 6px 20px; padding: 14px 22px; border-bottom: 1px solid var(--vp-c-divider); font-size: 15px; }
.bar strong { margin-right: auto; }
.tab { box-shadow: 0 3px 0 var(--trail); }
.body {
  display: grid; grid-template: 'spec design' 226px 'board board' auto 'words words' auto / minmax(0, 1fr) 160px;
  gap: 22px 24px; align-items: start; padding: 22px;
}
.raw, .spec { grid-area: spec; }
.raw {
  margin: 0; padding: 12px 14px; background: var(--site-moss); font: 13px/1.5 var(--vp-font-family-mono); white-space: pre-wrap;
  opacity: calc(1 - 2 * var(--out)); transform: translateY(calc(var(--out) * -36px));
}
.part {
  padding-left: 16px; border-left: 5px solid var(--trail);
  opacity: calc(2 * var(--in) - 1); transform: translateY(calc((1 - var(--in)) * 72px));
}
.part h3 { font-size: 20px; font-weight: 750; line-height: 1.3; }
.part p { margin: 6px 0; line-height: 1.5; }
.part ul { margin-top: 10px; padding-left: 18px; list-style: disc; line-height: 1.6; }
.design { grid-area: design; }
.beside { display: none; }
.phone { width: 138px; height: 210px; padding: 20px 12px; border: 2px solid var(--site-ink); border-radius: 16px; font-size: 14px; }
.phone b { display: block; margin-bottom: 10px; font-size: 16px; }
.phone i { display: flex; align-items: center; gap: 8px; padding: 7px 0; font-style: normal; border-top: 1px solid var(--vp-c-divider); }
.phone .done { color: var(--vp-c-text-2); text-decoration: line-through; }
.box { width: 13px; height: 13px; border: 2px solid currentColor; border-radius: 3px; }
.box.full { background: currentColor; }
.board { grid-area: board; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; font-size: 13.5px; line-height: 1.35; }
.card { margin-top: 8px; padding: 9px; min-height: 62px; border: 1px solid var(--vp-c-divider); border-radius: 5px; }
.progress { display: block; height: 4px; margin-top: 8px; background: var(--vp-c-divider); }
.progress span { display: block; height: 100%; background: var(--trail); }
.words { grid-area: words; display: flex; flex-wrap: wrap; gap: 0 28px; }
.words del { text-decoration-color: var(--trail); text-decoration-thickness: 2px; }
.words code { font-family: var(--vp-font-family-mono); font-size: 14px; }

/* Narrow: one thing at a time. The navigation bar scrolls away here, so the stage starts at the top. */
@media (max-width: 959px) {
  .picker { max-width: 620px; margin-inline: auto; }
  .picker.pinned { height: calc(100svh + var(--steps) * 60svh); }
  .stage { grid-template-columns: minmax(0, 1fr); gap: 20px; align-content: center; }
  .pinned .stage { top: 0; height: 100svh; }
  legend { margin-bottom: 14px; font-size: 27px; }
  .bar { gap: 6px 14px; padding: 10px 14px; font-size: 14px; }
  .bar strong { width: 100%; }
  .body { grid-template: none; padding: 16px 14px; }
  .body > * { grid-area: auto; }

  .pinned .trail { display: flex; gap: 8px; margin-bottom: 14px; }
  .pinned .captions { display: grid; min-height: 104px; }
  .pinned .module { grid-area: 1 / 1; margin: 0; opacity: 0; visibility: hidden; transition: opacity .2s; }
  .pinned .module.current { opacity: 1; visibility: visible; }
  .pinned .module .more { grid-template-rows: 1fr; margin-left: 0; }
  .pinned label { pointer-events: none; }
  .pinned label input, .pinned label .trail-mark { display: none; }
  .pinned .body { min-height: 260px; }
  .raw { padding: 10px 12px; font-size: 12px; line-height: 1.45; }
  .pinned .body > * { grid-area: 1 / 1; }
  .pinned .part {
    opacity: calc((2 * var(--in) - 1) * (1 - 2 * var(--out)));
    transform: translateY(calc((1 - var(--in)) * 72px - var(--out) * 36px));
  }
  .pinned .beside { display: block; margin: 0; font-size: 20px; font-weight: 750; line-height: 1.3; }
  .pinned .design { display: flex; justify-content: space-between; gap: 16px; }
  .pinned .words { display: block; font-size: 22px; }
  .pinned .words p { margin: 0 0 14px; }
  .pinned .words code { font-size: 18px; }
}
@media (max-width: 560px) {
  .first-tab { display: none; }
  .bar { min-height: 71px; align-content: start; }
  .board { grid-template-columns: minmax(0, 1fr); gap: 7px; }
  .column { display: grid; grid-template-columns: 82px 1fr; align-items: center; gap: 8px; }
  .card { margin: 0; padding: 6px 9px; min-height: 0; }
  .progress { margin-top: 5px; }
}
@media (max-width: 959px) and (max-height: 600px) {
  .pinned .stage { gap: 10px; }
  .pinned legend { margin-bottom: 8px; font-size: 24px; }
  .pinned .trail { margin-bottom: 8px; }
  .pinned .body { padding-block: 12px; }
}
</style>
