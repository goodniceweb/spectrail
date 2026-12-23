// The parts of `spectrail init` that run before a config exists: which OpenSpec
// to install, the Node check, the `openspec init` arguments, and `main`.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { main } from '../packages/core/src/cli.mjs';
import { nodeProblem, openspecInitArgs, openspecTarget } from '../packages/spectrail/src/openspec-setup.mjs';

const found = (openspec = {}) => ({ dir: false, version: null, installed: false, legacyCommands: false, ...openspec });
const target = (openspec) => openspecTarget(found(openspec));

test('no OpenSpec: range ^2.4.2, major 2', () => {
  assert.deepEqual(target(), { major: 2, range: '^2.4.2', tooOld: false });
});

test('no openspec/ folder: an OpenSpec on the PATH does not count', () => {
  assert.deepEqual(target({ version: '1.13.0' }), { major: 2, range: '^2.4.2', tooOld: false });
});

test('a copy in the project is kept', () => {
  assert.deepEqual(target({ installed: true, version: '1.14.1' }), { major: 1, range: null, tooOld: false });
  assert.deepEqual(target({ installed: true, version: '1.14.0', dir: true }), { major: 1, range: null, tooOld: false });
  assert.deepEqual(target({ installed: true, version: '2.0.0-beta.1' }), { major: 2, range: null, tooOld: false });
  assert.deepEqual(target({ installed: true, version: '3.1.0' }), { major: 2, range: null, tooOld: false });
});

test('a copy older than 1.14.0 is too old, and versions compare as numbers', () => {
  for (const version of ['1.13.0', '1.9.0', '0.23.0']) {
    assert.deepEqual(target({ installed: true, version }), { major: 1, range: null, tooOld: true }, version);
  }
});

test('openspec/ exists, a CLI on the PATH: the project keeps that version', () => {
  assert.deepEqual(target({ dir: true, version: '1.14.3' }), { major: 1, range: '^1.14.3', tooOld: false });
  assert.deepEqual(target({ dir: true, version: '2.1.0', legacyCommands: true }), { major: 2, range: '^2.1.0', tooOld: false });
  assert.deepEqual(target({ dir: true, version: '1.9.0' }), { major: 1, range: '^1.9.0', tooOld: true });
});

test('openspec/ exists, no CLI anywhere, .claude/commands/opsx exists: range ^1.14.0', () => {
  assert.deepEqual(target({ dir: true, legacyCommands: true }), { major: 1, range: '^1.14.0', tooOld: false });
});

test('openspec/ exists, no CLI anywhere, no opsx commands: range ^2.4.2', () => {
  assert.deepEqual(target({ dir: true }), { major: 2, range: '^2.4.2', tooOld: false });
});

test('nodeProblem: 22.13.0 with 2 names 22.20.0; 22.19.0 with 1 is null; 24.0.0 with 2 is null', () => {
  const problem = nodeProblem('22.13.0', 2);
  for (const part of ['22.13.0', '22.20.0', 'https://nodejs.org']) assert.ok(problem.includes(part), part);
  assert.equal(nodeProblem('22.19.0', 1), null);
  assert.equal(nodeProblem('24.0.0', 2), null);
  assert.equal(nodeProblem('22.20.0', 2), null);
  assert.ok(nodeProblem('22.9.0', 2));
  assert.ok(nodeProblem('22.18.0', 1).includes('22.19.0'));
  assert.equal(nodeProblem('v24.0.0', 2), null);
});

test('init args: 2.4.2 has --scope project; 2.0.0 and 1.14.3 do not', () => {
  assert.deepEqual(openspecInitArgs({ tool: 'claude', version: '2.4.2' }),
    ['init', '--tools', 'claude', '--no-animation', '--scope', 'project', '.']);
  assert.ok(openspecInitArgs({ tool: 'claude', version: '2.1.0' }).includes('--scope'));
  for (const version of ['2.0.0', '1.14.3']) {
    assert.deepEqual(openspecInitArgs({ tool: 'cursor', version }),
      ['init', '--tools', 'cursor', '--no-animation', '.'], version);
  }
});

/** Makes a new folder the current one, and collects what the CLI prints.
 * @param {any} t @param {Record<string, string>} [files] */
function project(t, files = {}) {
  const root = mkdtempSync(join(tmpdir(), 'spectrail-cli-'));
  const before = process.cwd();
  for (const [name, content] of Object.entries(files)) writeFileSync(join(root, name), content);
  process.chdir(root);
  t.after(() => {
    process.chdir(before);
    rmSync(root, { recursive: true, force: true });
  });
  const out = [];
  for (const name of /** @type {const} */ (['log', 'error'])) {
    t.mock.method(console, name, (...args) => out.push(args.join(' ')));
  }
  return { text: () => out.join('\n') };
}

/** @param {(args: string[]) => Promise<number>} run */
const commands = (run = async () => 0) => ({
  init: { describe: 'add Spectrail to a project', run },
});

test('main runs a given command in a folder with no config', async (t) => {
  const { text } = project(t);
  const calls = [];
  const code = await main(['init', '--tool', 'claude', '--yes'], {
    commands: commands(async (args) => {
      calls.push(args);
      return 3;
    }),
  });
  assert.equal(code, 3);
  assert.deepEqual(calls, [['--tool', 'claude', '--yes']]);
  assert.equal(text(), '');
});

test('main prints the error of a given command and gives exit code 1', async (t) => {
  const { text } = project(t);
  const run = async () => {
    throw new Error('it broke');
  };
  assert.equal(await main(['init'], { commands: commands(run) }), 1);
  assert.equal(text(), '[spectrail] ERROR: it broke');
});

test('the usage text lists the given commands', async (t) => {
  const { text } = project(t);
  assert.equal(await main(['--help'], { commands: commands() }), 0);
  assert.match(text(), /init +add Spectrail to a project/);
});

test('the usage text of an unknown command lists the given commands', async (t) => {
  const { text } = project(t, { 'spectrail.config.mjs': 'export default {};\n' });
  assert.equal(await main(['toString'], { commands: commands() }), 1);
  assert.match(text(), /Unknown command: toString/);
  assert.match(text(), /init +add Spectrail to a project/);
});

test('without a config, the error names init', async (t) => {
  const { text } = project(t);
  for (const command of ['dev', 'build', 'check', 'prepare']) {
    assert.equal(await main([command], { commands: commands() }), 1);
  }
  assert.equal(text().match(/No config file.*\nRun: npx spectrail init/g)?.length, 4);
});

test('without the init command, the error does not name it', async (t) => {
  const { text } = project(t);
  assert.equal(await main(['check']), 1);
  assert.match(text(), /No config file/);
  assert.doesNotMatch(text(), /spectrail init/);
});

test('init and add with only @spectrail/core: the message names the spectrail package', async (t) => {
  for (const files of /** @type {Record<string, string>[]} */ ([{}, { 'spectrail.config.mjs': 'export default {};\n' }])) {
    await t.test(`${Object.keys(files).length} config files`, async (t) => {
      const { text } = project(t, files);
      for (const command of ['init', 'add']) {
        assert.equal(await main([command]), 1);
        assert.ok(text().includes(`\n\`${command}\` is in the \`spectrail\` package. Install it first: npm i -D spectrail`), text());
      }
      await main(['other']);
      assert.equal(text().match(/npm i -D spectrail/g).length, 2);
    });
  }
});

test('a wrong --config path does not name init', async (t) => {
  const { text } = project(t);
  assert.equal(await main(['check', '--config', 'other.mjs'], { commands: commands() }), 1);
  assert.match(text(), /No config file/);
  assert.doesNotMatch(text(), /spectrail init/);
});

test('an error from inside a config does not name init', async (t) => {
  for (const content of ['export default {', "import 'no-such-package';\n"]) {
    await t.test(content, async (t) => {
      const { text } = project(t, { 'spectrail.config.mjs': content });
      assert.equal(await main(['check'], { commands: commands() }), 1);
      assert.match(text(), /ERROR/);
      assert.doesNotMatch(text(), /spectrail init/);
    });
  }
});
