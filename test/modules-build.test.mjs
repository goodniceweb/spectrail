// Every choice of modules gives a site that builds. With SPECTRAIL_E2E=1, one more
// test sets up a project with the real `openspec init`.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { MODULES } from '../packages/spectrail/src/modules.mjs';
import { renderConfig } from '../packages/spectrail/src/spectrail-config.mjs';
import { fakePen } from './helpers/fake-pen.mjs';
import { write } from './helpers/init-project.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BIN = join(ROOT, 'packages/spectrail/bin/spectrail.mjs');
const BUILDS = join(ROOT, '.example-build');
const OPENSPEC = join(ROOT, 'node_modules/@fission-ai/openspec/bin/openspec.js');
/** @type {Record<string, string | undefined>} */
const ENV = { ...process.env, OPENSPEC_TELEMETRY: '0', NO_COLOR: '1' };
delete ENV.PEN_CLI_KEY;
const run = promisify(execFile);

// The folder that each module makes in the site.
const PAGES = { reader: 'specs', pen: 'design', kanban: 'board', vocabulary: 'vocabulary' };
const NAMES = MODULES.map((m) => m.name);
// Each non-empty choice: the bits of 1..15 say which modules it has.
const CHOICES = Array.from({ length: 2 ** NAMES.length - 1 }, (_, i) => NAMES.filter((_name, bit) => (i + 1) & (1 << bit)));

// project(modules, cli) -> a new copy of the sample with this choice of modules.
function project(modules, cli) {
  const dir = join(BUILDS, 'modules', modules.join('-'));
  rmSync(dir, { recursive: true, force: true });
  cpSync(join(ROOT, 'examples/basic/openspec'), join(dir, 'openspec'), { recursive: true });
  const config = renderConfig({
    title: 'Todo app specs',
    modules: modules.map((name) => ({ name, options: name === 'pen' ? { cli } : {} })),
  });
  write(dir, { 'design/app.pen': '{}', 'spectrail.config.mjs': config });
  return dir;
}

test('every choice of modules builds and passes the check', { concurrency: 4, timeout: 600_000 }, async (t) => {
  // Not logged in: the export cannot run, with or without a key on this computer.
  const cli = fakePen(1);
  t.after(() => rmSync(dirname(cli), { recursive: true, force: true }));
  assert.equal(CHOICES.length, 15);

  await Promise.all(CHOICES.map((modules) => t.test(modules.join(', '), async () => {
    const dir = project(modules, cli);
    const spectrail = (command) => run(process.execPath, [BIN, command, '--config', 'spectrail.config.mjs'], { cwd: dir, env: ENV });
    const build = await spectrail('build');
    const check = await spectrail('check');
    assert.match(check.stdout, /check: 0 errors/);
    if (modules.includes('pen')) assert.match(build.stderr, /screens are not exported/);

    const dist = join(dir, '.spectrail/dist');
    assert.ok(existsSync(join(dist, 'index.html')));
    for (const name of NAMES) assert.equal(existsSync(join(dist, PAGES[name])), modules.includes(name), `${PAGES[name]}/`);
  })));
});

// emptyHome(t) -> a temporary home folder, and an environment that uses it.
function emptyHome(t) {
  const home = mkdtempSync(join(tmpdir(), 'spectrail-home-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  /** @type {Record<string, string | undefined>} */
  const env = {
    ...ENV,
    HOME: home,
    USERPROFILE: home,
    XDG_CONFIG_HOME: join(home, 'xdg/config'),
    XDG_DATA_HOME: join(home, 'xdg/data'),
    XDG_CACHE_HOME: join(home, 'xdg/cache'),
    XDG_STATE_HOME: join(home, 'xdg/state'),
    CODEX_HOME: join(home, 'codex'),
    // A version manager can have a `node` on the PATH that needs the real home folder.
    PATH: `${dirname(process.execPath)}${delimiter}${process.env.PATH}`,
  };
  delete env.CLAUDE_CONFIG_DIR;
  return { home, env };
}

// The command runs `runInit`. It gets its own process, so that nothing of the real
// home folder reaches OpenSpec.
test('init with the real OpenSpec: the AI gets the rules, and the home folder gets no skills', {
  skip: process.env.SPECTRAIL_E2E !== '1' && 'set SPECTRAIL_E2E=1 to run it',
  timeout: 300_000,
}, async (t) => {
  const { home, env } = emptyHome(t);
  mkdirSync(BUILDS, { recursive: true });
  const root = mkdtempSync(join(BUILDS, 'setup-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  // The lock file makes it a project of its own, not a part of this workspace. The
  // packages are in this repository, so `init` installs nothing.
  writeFileSync(join(root, 'package.json'), JSON.stringify({
    name: 'setup', private: true, devDependencies: { spectrail: '*', '@fission-ai/openspec': '*' },
  }));
  writeFileSync(join(root, 'package-lock.json'), JSON.stringify({ name: 'setup', lockfileVersion: 3, packages: {} }));

  const options = { cwd: root, env };
  // A failed command rejects, so this asserts exit code 0.
  await run(process.execPath, [BIN, 'init', '--modules', 'reader,kanban', '--tool', 'claude', '--yes'], options);

  const openspec = async (...args) => (await run(process.execPath, [OPENSPEC, ...args], options)).stdout;
  await openspec('new', 'change', 'probe');
  const specs = await openspec('instructions', 'specs', '--change', 'probe');
  assert.ok(specs.includes(MODULES[0].make().ai.rules.specs[0]), specs);
  const apply = await openspec('instructions', 'apply', '--change', 'probe');
  assert.ok(apply.includes('The progress board reads these marks.'), apply);
  for (const name of ['.agents', '.claude']) assert.equal(existsSync(join(home, name)), false, `~/${name}`);
});
