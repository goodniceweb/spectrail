// The pen plugin without a pen.dev key, and with the .pen files in the project root.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { createContext, loadSpecs } from '../packages/core/src/index.mjs';
import { PenUnavailableError, staleFiles } from '../packages/pen/src/export.mjs';
import { pen } from '../packages/pen/src/index.mjs';
import { fakePen } from './helpers/fake-pen.mjs';

// A key in the env stops the code from reading the Keychain of the machine.
// The fake CLI does not use it: its `status` exit code says if the login works.
process.env.PEN_CLI_KEY = 'fake-test-key';

const SHARP_HELP = /https:\/\/github\.com\/goodniceweb\/spectrail\/blob\/main\/docs\/quick-start\.md#if-the-install-fails-at-sharp/;

const spec = (refs) => [
  '# app Specification', '', '## Purpose', '', 'A test.', '', '## Requirements', '',
  '### Requirement: Home screen', '', 'The app SHALL show a home screen.', '',
  ...refs.map((r) => `<!-- screen: ${r} -->`), '',
  '#### Scenario: Open', '', '- **WHEN** the app opens', '- **THEN** the home screen shows', '',
].join('\n');

function put(file, content) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

// project(t, options) -> { plugin, ctx, outDir } for a temporary project with one UI spec.
// Options other than `refs`, `pens`, and `status` go to the plugin.
/** @param {any} t @param {{ refs?: string[], pens?: string[], status?: number, [option: string]: any }} [opts] */
function project(t, { refs = ['design/app.pen#abc'], pens = ['design/app.pen'], status = 1, ...options } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'spectrail-pen-'));
  const cli = fakePen(status);
  t.after(() => {
    rmSync(root, { recursive: true, force: true });
    rmSync(dirname(cli), { recursive: true, force: true });
  });
  for (const p of pens) put(join(root, p), '{}');
  const specsDir = join(root, 'openspec/specs');
  put(join(specsDir, 'ui/app/spec.md'), spec(refs));
  const plugin = pen({ cli, uiSpecs: ['ui/**'], ...options });
  const ctx = createContext({
    file: join(root, 'spectrail.config.mjs'), root, specsDir, cacheDir: join(root, '.spectrail/cache'), plugins: [plugin],
  });
  ctx.specs = loadSpecs(specsDir);
  return { plugin, ctx, outDir: ctx.cacheDir('pen') };
}

// exported(outDir, files, sources) writes the result of an earlier export, one screen for each file.
// The default fingerprint 'old' fits no file, so each file counts as changed.
function exported(outDir, files = ['app.pen'], sources = Object.fromEntries(files.map((f) => [f, 'old']))) {
  const screens = files.map((file) => ({ file, id: 'abc', name: 'Home', width: 390, height: 844 }));
  for (const f of files) put(join(outDir, f.replace(/\.pen$/, ''), 'abc.webp'), 'image');
  put(join(outDir, 'screens.json'), JSON.stringify({ sources, screens }));
}

// upToDate(ctx, outDir, designDir) writes an export with the current fingerprint of app.pen.
function upToDate(ctx, outDir, designDir = 'design') {
  const { prints } = staleFiles(join(ctx.root, designDir), {});
  exported(outDir, ['app.pen'], prints);
}

const manifestOf = (outDir) => JSON.parse(readFileSync(join(outDir, 'screens.json'), 'utf8'));

async function run({ plugin, ctx }) {
  await plugin.prepare(ctx, { force: false });
  plugin.load(ctx);
  return plugin.checks(ctx);
}

const block = ({ plugin, ctx }) => plugin.hooks['reader:requirement'](
  { spec: ctx.specs[0], req: ctx.specs[0].requirements[0] }, ctx,
);

test('no key: prepare warns and does not throw', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const p = project(t);
  await assert.doesNotReject(async () => p.plugin.prepare(p.ctx, { force: false }));
  const text = warn.mock.calls.map((c) => c.arguments.join(' ')).join('\n');
  assert.match(text, /Developer Keys/);
  assert.match(text, /export PEN_CLI_KEY=/);
  assert.match(text, /security add-generic-password -U -a \$USER -s pen-cli-key -w/);
  assert.doesNotMatch(text, /fake-test-key/);
});

test('no key and strict: true: prepare throws', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const p = project(t, { strict: true });
  await assert.rejects(async () => p.plugin.prepare(p.ctx, { force: false }), PenUnavailableError);
});

test('no key: checks give one warning and no error', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const results = await run(project(t));
  assert.deepEqual(results.map((r) => r.level), ['warning']);
  assert.match(results[0].message, /PEN_CLI_KEY/);
});

test('no key and no .pen ref: the old warning stays', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const results = await run(project(t, { refs: ['none'] }));
  assert.deepEqual(results, [{ level: 'warning', message: 'no screens are exported' }]);
});

test('no key: the requirement says that the screen is not exported yet', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const p = project(t);
  await run(p);
  assert.match(block(p), /not exported yet/);
  assert.doesNotMatch(block(p), /not found in the export/);
});

test('no key: screens from an earlier export stay visible', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const p = project(t);
  exported(p.outDir);
  const results = await run(p);
  assert.deepEqual(results, []);
  assert.match(block(p), /<img src="\/screens\/app\/abc\.webp"/);
});

test('no key: a removed .pen file leaves the manifest, the other screens stay', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const p = project(t, { pens: ['design/app.pen', 'design/new.pen'] });
  exported(p.outDir, ['gone.pen']);
  await run(p);
  assert.deepEqual(manifestOf(p.outDir), { sources: {}, screens: [] });
  assert.equal(existsSync(join(p.outDir, 'gone')), false);
});

test('a ref to a .pen file that does not exist is still an error', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const p = project(t, { refs: ['design/typo.pen#abc'] });
  const results = await run(p);
  assert.match(results.find((r) => r.level === 'error').message, /design\/typo\.pen#abc/);
  assert.match(block(p), /not found in the export/);
});

test('a ref to a .pen file that is never exported is still an error', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const p = project(t, { refs: ['design/ui.lib.pen#abc'], pens: ['design/app.pen', 'design/ui.lib.pen'] });
  const results = await run(p);
  assert.ok(results.some((r) => r.level === 'error' && r.message.includes('design/ui.lib.pen#abc')));
});

test('a login that works, but a failed export: prepare throws', async (t) => {
  const p = project(t, { status: 0 });
  await assert.rejects(
    async () => p.plugin.prepare(p.ctx, { force: false }),
    (/** @type {Error} */ err) => !(err instanceof PenUnavailableError) && /no screen list/.test(err.message),
  );
});

const root = { designDir: '.', pens: ['app.pen'] };

test('designDir ".": app.pen#abc is a screen of the root file', (t) => {
  const p = project(t, { ...root, refs: ['app.pen#abc'] });
  exported(p.outDir);
  p.plugin.load(p.ctx);
  assert.equal(p.ctx.data.pen.badRefs.length, 0);
  assert.equal(p.ctx.data.pen.noSpec.length, 0);
  assert.equal(p.ctx.data.pen.noScreen.length, 0);
  assert.match(block(p), /<img src="\/screens\/app\/abc\.webp"/);
  const [gallery] = p.plugin.pages(p.ctx);
  assert.match(gallery.content, /ui\/app: Home screen/);
});

test('designDir ".": a wrong screen id is an error, a screen with no spec has a root path', (t) => {
  const p = project(t, { ...root, refs: ['app.pen#zzz', 'app.pen'] });
  upToDate(p.ctx, p.outDir, '.');
  p.plugin.load(p.ctx);
  const messages = p.plugin.checks(p.ctx).map((r) => r.message);
  assert.match(messages[0], /names app\.pen#zzz/);
  assert.match(messages[1], /^screen app\.pen#abc \(Home\)/);
  // The link to the whole file is in the gallery.
  assert.match(p.plugin.pages(p.ctx)[0].content, /link the whole file, with no screen id: .*Home screen/);
});

test('designDir ".": a bare file link goes to the gallery', (t) => {
  const p = project(t, { ...root, refs: ['app.pen'] });
  exported(p.outDir);
  p.plugin.load(p.ctx);
  assert.match(block(p), /href="\/design\/#app"/);
});

test('designDir ".": no key gives one warning; a .pen path in a folder is not a screen of the root', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const p = project(t, { ...root, refs: ['app.pen#abc', 'other/x.pen#abc'] });
  const results = await run(p);
  assert.deepEqual(results.map((r) => r.level), ['warning']);
});

test('no key: a bare file ref gives the key warning too', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const p = project(t, { refs: ['design/app.pen'] });
  const results = await run(p);
  assert.deepEqual(results.map((r) => r.level), ['warning']);
  assert.match(results[0].message, /PEN_CLI_KEY/);
  assert.equal(p.ctx.data.pen.notExported, true);
});

test('no key: a new screen in a changed file is not exported yet, not an error', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const p = project(t, { refs: ['design/app.pen#abc', 'design/app.pen#new'] });
  upToDate(p.ctx, p.outDir);
  put(join(p.ctx.root, 'design/app.pen'), '{ "changed": true }');
  const results = await run(p);
  assert.deepEqual(results.map((r) => r.level), ['warning']);
  assert.match(results[0].message, /PEN_CLI_KEY/);
  assert.match(results[0].message, /@pen\.dev\/cli/);
  assert.match(results[0].message, SHARP_HELP);
  assert.match(block(p), /not exported yet/);
  assert.doesNotMatch(block(p), /not found in the export/);
  assert.match(block(p), /<img src="\/screens\/app\/abc\.webp"/);
});

test('a wrong id in an up-to-date export is an error', async (t) => {
  const p = project(t, { refs: ['design/app.pen#zzz'] });
  upToDate(p.ctx, p.outDir);
  const results = await run(p);
  assert.ok(results.some((r) => r.level === 'error' && r.message.includes('design/app.pen#zzz')));
  assert.match(block(p), /not found in the export/);
});

test('no pen CLI: screens of a removed file go, the others stay', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const p = project(t, { cli: null, refs: ['design/gone.pen#abc'], pens: ['design/app.pen', 'design/new.pen'] });
  exported(p.outDir, ['app.pen', 'gone.pen']);
  const results = await run(p);
  assert.match(warn.mock.calls[0].arguments[0], /not installed/);
  assert.match(warn.mock.calls[0].arguments[0], SHARP_HELP);
  const manifest = manifestOf(p.outDir);
  assert.deepEqual(Object.keys(manifest.sources), ['app.pen']);
  assert.deepEqual(manifest.screens.map((s) => s.file), ['app.pen']);
  assert.equal(existsSync(join(p.outDir, 'gone')), false);
  assert.equal(existsSync(join(p.outDir, 'app/abc.webp')), true);
  assert.ok(results.some((r) => r.level === 'error' && r.message.includes('design/gone.pen#abc')));
});

test('a failed export leaves no temporary folder', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const p = project(t);
  await run(p);
  assert.equal(existsSync(join(p.outDir, 'app.tmp')), false);
});
