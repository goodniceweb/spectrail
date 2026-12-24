<script setup>
import { withBase } from 'vitepress';
import CommandLine from './CommandLine.vue';
import ModulePicker from './ModulePicker.vue';
</script>

<template>
  <div class="home">
    <header class="hero">
      <div class="inner">
        <h1>Make OpenSpec actually useful, your way.</h1>
        <p class="lead">
          OpenSpec is a way to write down what your product should do before your AI builds it.
          Spectrail adds the parts you're missing.
        </p>
        <p class="fits">Works for <a href="#greenfield">greenfield</a> and <a href="#brownfield">brownfield</a> projects.</p>
        <div class="actions">
          <CommandLine command="npx spectrail init" />
          <a class="start" :href="withBase('/quick-start')">Read the quick start</a>
        </div>
        <p class="new">New to OpenSpec? <a :href="withBase('/what-is-openspec')">Start here</a></p>
      </div>
    </header>

    <section class="inner pick"><ModulePicker /></section>

    <section class="inner real">
      <div>
        <h2>It runs on your computer</h2>
        <p>
          Spectrail reads the OpenSpec files in your project and turns them into a website that only you
          see. This is the board of a small todo app. When a file changes, the page changes too.
        </p>
      </div>
      <a :href="withBase('/modules/progress-board')">
        <img :src="withBase('/shots/board.png')" width="1500" height="640" loading="lazy"
          alt="The Spectrail board with five columns: Exploring, Todo, In progress, Testing, and Done">
      </a>
    </section>

    <section class="inner both">
      <h2>New product or old code, it fits both</h2>
      <p class="intro">
        The setup is the same, and so is what you tell your AI. It looks at your project and sees where to start.
      </p>
      <div class="cases">
        <article id="greenfield">
          <h3>Greenfield</h3>
          <p class="when">You start something new, maybe in an empty folder.</p>
          <ul>
            <li>Your AI asks who the product is for and what it must do first.</li>
            <li>It plans one small first change that a real user can try.</li>
            <li>When that change is built and archived, its requirements become your first specs.</li>
          </ul>
        </article>
        <article id="brownfield">
          <h3>Brownfield</h3>
          <p class="when">You have code already, and maybe no specs at all.</p>
          <ul>
            <li>Your AI reads the code, tests, and documents, and writes down what the product does today.</li>
            <li>It does one area at a time, and shows you one spec before it writes more.</li>
            <li>It keeps a list of what is left, so you can stop and go on another day.</li>
          </ul>
        </article>
      </div>
    </section>

    <section class="inner steps">
      <h2>Your AI does the writing</h2>
      <ol>
        <li>
          <h3>Set it up</h3>
          <code>npx spectrail init</code>
          <p>Choose your modules. You see the list of files first, and nothing changes until you say yes.</p>
        </li>
        <li>
          <h3>Tell your AI</h3>
          <code>Draft our first specs with Spectrail</code>
          <p>It writes the specs of one area, or plans the first change of a new product. You review the result.</p>
        </li>
        <li>
          <h3>Look at it</h3>
          <code>npx spectrail dev</code>
          <p>Your specs, your board, and your words, at one address on your computer.</p>
        </li>
      </ol>
      <a class="start" :href="withBase('/quick-start')">Read the quick start</a>
    </section>

    <footer class="inner">
      <p>Spectrail is free and open source, under the MIT license.
        <a href="https://github.com/goodniceweb/spectrail">See the code on GitHub</a></p>
    </footer>
  </div>
</template>

<style scoped>
.inner { max-width: 1240px; margin: 0 auto; padding-inline: 32px; }
.hero { background: var(--site-moss); }
.hero .inner { padding-block: 68px 60px; }
h1 { max-width: 15ch; font-size: clamp(42px, 7.2vw, 92px); font-weight: 850; line-height: .98; letter-spacing: -.025em; text-wrap: balance; }
.lead { max-width: 56ch; margin-top: 28px; font-size: clamp(18px, 1.7vw, 22px); line-height: 1.5; }
.actions { display: flex; flex-wrap: wrap; align-items: stretch; gap: 14px; margin-top: 32px; }
.start { display: inline-flex; align-items: center; padding: 13px 22px; border-radius: 6px; background: var(--site-ink); color: var(--vp-c-bg); font-weight: 700; }
.start:hover { background: var(--vp-c-brand-1); }
.fits { margin-top: 18px; font-size: 18px; font-weight: 700; }
.fits a { color: var(--vp-c-brand-1); text-decoration: underline; text-underline-offset: 3px; }
.new { margin-top: 20px; }
.new a, footer a { color: var(--vp-c-brand-1); font-weight: 650; text-decoration: underline; text-underline-offset: 3px; }
.pick { padding-block: 60px; }
h2 { font-size: clamp(28px, 3.2vw, 40px); font-weight: 820; line-height: 1.1; letter-spacing: -.015em; }
.real { display: grid; gap: 28px; padding-block: 24px 80px; }
.real p { max-width: 62ch; margin-top: 12px; font-size: 18px; line-height: 1.55; }
.real img { width: 100%; height: auto; border: 2px solid var(--site-ink); border-radius: 8px; }
.both { padding-block: 8px 80px; }
.both .intro { max-width: 62ch; margin-top: 12px; font-size: 18px; line-height: 1.55; }
.cases { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 28px; margin-top: 28px; }
.cases article { padding: 26px 28px 28px; border: 2px solid var(--site-ink); border-radius: 8px; scroll-margin-top: 88px; }
.cases h3 { font-size: 24px; font-weight: 800; }
.cases .when { margin-top: 6px; font-weight: 650; }
.cases ul { margin-top: 16px; padding-left: 20px; list-style: disc; }
.cases li { margin-top: 8px; line-height: 1.5; }
.steps { padding-block: 8px 80px; }
.steps ol { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 36px; margin: 28px 0 36px; counter-reset: step; }
.steps li { counter-increment: step; }
.steps h3 { margin-bottom: 10px; font-size: 20px; font-weight: 750; }
.steps h3::before { content: counter(step) '. '; }
.steps code { display: block; padding: 11px 13px; border-radius: 5px; background: var(--site-moss); font: 600 14.5px/1.4 var(--vp-font-family-mono); }
.steps p { margin-top: 10px; color: var(--vp-c-text-2); line-height: 1.5; }
footer { padding-block: 28px 44px; border-top: 1px solid var(--vp-c-divider); }
@media (max-width: 959px) { .steps ol, .cases { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 640px) { .inner { padding-inline: 20px; } .hero .inner { padding-block: 48px 44px; } .pick { padding-block: 48px; } }
</style>
