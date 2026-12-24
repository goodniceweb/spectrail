// The commands `spectrail init` and `spectrail add`, with a fake `exec` and a fake home folder.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  chmodSync, existsSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { basename, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { applySetup } from '../packages/spectrail/src/apply.mjs';
import { exec as realExec } from '../packages/spectrail/src/exec.mjs';
import { runAdd, runInit } from '../packages/spectrail/src/init.mjs';
import { undoFormat } from '../packages/spectrail/src/openspec-config.mjs';
import { planSetup } from '../packages/spectrail/src/plan.mjs';
import { fakeExec, folder, look, openspecCopy, runWith, snapshot, write } from './helpers/init-project.mjs';

const NAMES = ['reader', 'pen', 'kanban', 'vocabulary'];
const read = (root, path) => readFileSync(join(root, path), 'utf8');
const config = (root) => parse(read(root, 'openspec/config.yaml'));

const run = runWith;
const add = (t, root, args, options = {}) => run(t, root, args, { command: runAdd, ...options });
const YES = ['--tool', 'claude', '--yes'];

test('empty folder, --modules reader --tool claude --yes: writes the files of the spec and exits 0', async (t) => {
  const root = folder(t);
  const { code, text, calls, asked } = await run(t, root, ['--modules', 'reader', ...YES], { isTTY: false });
  assert.equal(code, 0, text);
  assert.deepEqual(asked, []);
  assert.equal(JSON.parse(read(root, 'package.json')).private, true);
  assert.equal(JSON.parse(read(root, 'package.json')).name, basename(root).toLowerCase());
  assert.match(read(root, 'spectrail.config.mjs'), new RegExp(`title: '${basename(root)}',\n  plugins: \\[\n    reader\\(\\),\n  \\]`));
  assert.equal(config(root).rules.specs.length, 3);
  assert.equal(read(root, '.gitignore'), '.spectrail/\nnode_modules/\n');
  assert.match(read(root, '.agents/skills/spectrail-first-specs/SKILL.md'), /^---\nname: spectrail-first-specs/);
  assert.equal(snapshot(root)['.claude/skills/spectrail-first-specs'], '-> ../../.agents/skills/spectrail-first-specs');
  // OpenSpec runs from the copy in the project, with this Node.
  assert.deepEqual([calls[1].command, ...calls[1].args], [
    process.execPath, join(root, 'node_modules/@fission-ai/openspec/bin/openspec.js'),
    'init', '--tools', 'claude', '--no-animation', '--scope', 'project', '.',
  ]);
  assert.equal(calls[1].options.cwd, root);
  assert.ok(text.includes(root), 'the full path of the project');
  assert.match(text, /1\. Tell your AI: {2}"Draft our first specs with Spectrail"\n2\. Then run: {6}npx spectrail dev/);
});

test('only chosen modules: no pen rule, no pen skill, no pen in the config', async (t) => {
  const root = folder(t, { 'design/a.pen': 'x' });
  assert.equal((await run(t, root, ['--modules', 'reader,kanban', ...YES])).code, 0);
  assert.doesNotMatch(read(root, 'openspec/config.yaml'), /screen/);
  assert.equal(existsSync(join(root, '.agents/skills/spectrail-screens')), false);
  assert.equal(existsSync(join(root, '.agents/skills/spectrail-vocabulary')), false);
  assert.doesNotMatch(read(root, 'spectrail.config.mjs'), /pen|vocabulary/);
});

test('all modules: every rule and skill has its values, and the plugins are in the config', async (t) => {
  const root = folder(t, { 'web/ui/a.pen': 'x' });
  assert.equal((await run(t, root, ['--modules', NAMES.join(','), ...YES])).code, 0);
  assert.match(read(root, 'spectrail.config.mjs'), /pen\(\{ designDir: 'web\/ui' \}\)/);
  assert.match(read(root, '.agents/skills/spectrail-screens/SKILL.md'), /web\/ui/);
  for (const [path, text] of Object.entries(snapshot(root))) {
    if (/spectrail|config/.test(path)) assert.doesNotMatch(text, /\{\{/, path);
  }
});

test('.pen files in the project root: the empty prefix is filled in', async (t) => {
  const root = folder(t, { 'app.pen': 'x' });
  assert.equal((await run(t, root, ['--modules', 'pen', ...YES])).code, 0);
  assert.doesNotMatch(read(root, '.agents/skills/spectrail-screens/SKILL.md'), /\{\{/);
});

test('a second run changes no file', async (t) => {
  for (const tool of ['claude', 'codex']) {
    const root = folder(t, { 'ui/a.pen': 'x' });
    const args = ['--modules', NAMES.join(','), '--tool', tool, '--yes'];
    assert.equal((await run(t, root, args)).code, 0);
    // More .pen files in another folder do not change the folder of the config.
    write(root, { 'other/a.pen': 'x', 'other/b.pen': 'x' });
    const before = snapshot(root);
    const second = await run(t, root, args);
    assert.equal(second.code, 0, second.text);
    assert.deepEqual(second.calls, []);
    assert.deepEqual(snapshot(root), before);
  }
});

test('a second run with nothing to do asks for no confirmation', async (t) => {
  const root = folder(t);
  await run(t, root, ['--modules', 'reader', ...YES]);
  const { code, asked } = await run(t, root, [], { answers: { modules: ['reader'], tool: 'claude' } });
  assert.deepEqual([code, asked], [0, ['modules', 'tool']]);
});

test('Ctrl+C at each of the three questions: exit 1, the folder is unchanged', async (t) => {
  const answers = { modules: ['reader'], tool: 'claude', confirm: true };
  for (const [name, value] of /** @type {[string, any][]} */ ([['modules', null], ['tool', null], ['confirm', null], ['confirm', false]])) {
    const root = folder(t, { 'a.txt': 'mine' });
    const before = snapshot(root);
    const { code, calls } = await run(t, root, [], { answers: { ...answers, [name]: value } });
    assert.equal(code, 1);
    assert.deepEqual(calls, []);
    assert.deepEqual(snapshot(root), before);
  }
});

test('flags can be combined: only what is missing is asked', async (t) => {
  const answers = { modules: ['reader'], tool: 'claude', confirm: true };
  const asked = async (args) => (await run(t, folder(t), args, { answers })).asked;
  assert.deepEqual(await asked(['--modules', 'reader']), ['tool', 'confirm']);
  assert.deepEqual(await asked(['--tool=claude']), ['modules', 'confirm']);
  assert.deepEqual(await asked(['--yes']), []);
});

test('--yes alone: the preselected modules, and the first found tool or agents', async (t) => {
  const root = folder(t, { 'design/a.pen': '', '.gemini/': '' });
  const { calls } = await run(t, root, ['--yes']);
  assert.match(read(root, 'spectrail.config.mjs'), /import \{ defineConfig, kanban, pen, reader \}/);
  assert.ok(calls[1].args.includes('gemini'));
  assert.ok((await run(t, folder(t), ['--yes'])).calls[1].args.includes('agents'));
});

test('the install fails: exit 1, the message has the full command; the next run completes', async (t) => {
  const root = folder(t);
  const args = ['--modules', 'reader', ...YES];
  const first = await run(t, root, args, { exec: fakeExec({ fail: (command) => command === 'npm' }) });
  assert.equal(first.code, 1);
  assert.match(first.text, /npm install -D "spectrail@\^\d+\.\d+\.\d+" "@fission-ai\/openspec@\^2\.4\.2"/);
  assert.match(first.text, /some output\nnpm error E404/);
  assert.equal(existsSync(join(root, 'spectrail.config.mjs')), false);
  const second = await run(t, root, args);
  assert.equal(second.code, 0, second.text);
  assert.ok(existsSync(join(root, 'spectrail.config.mjs')));
});

test('sharp: the install does not use a libvips of the computer, unless the user wants that', async (t) => {
  const env = async (modules, files = {}, own = {}) => (await run(t, folder(t, files), ['--modules', modules, ...YES], { env: own })).calls[0].options.env ?? {};
  const wanted = { SHARP_IGNORE_GLOBAL_LIBVIPS: '1' };
  assert.deepEqual(await env('pen'), wanted);
  assert.deepEqual(await env('reader', { 'package.json': '{"devDependencies":{"@pen.dev/cli":"^0.3.0"}}' }), wanted);
  assert.deepEqual(await env('reader'), {});
  assert.deepEqual(await env('pen', {}, { SHARP_FORCE_GLOBAL_LIBVIPS: '1' }), {});
  assert.deepEqual(await env('pen', {}, { SHARP_FORCE_GLOBAL_LIBVIPS: '' }), wanted);
});

test('an install that fails at sharp: the message names the variable, with no shell syntax', async (t) => {
  const text = async (output) => (await run(t, folder(t), ['--modules', 'reader', ...YES], { exec: fakeExec({ fail: () => true, output }) })).text;
  const failed = await text('npm error sharp: Attempting to build from source via node-gyp');
  assert.match(failed, /set the environment variable `SHARP_IGNORE_GLOBAL_LIBVIPS=1`, then run it again/i);
  assert.match(failed, /quick-start\.md#if-the-install-fails-at-sharp/);
  assert.doesNotMatch(failed, /export |\$env:/);
  assert.doesNotMatch(await text('npm error other'), /SHARP/);
});

test('OpenSpec is not in the project after the install: a clear error', async (t) => {
  const root = folder(t);
  const exec = { calls: [], exec: async (command) => ({ code: command === 'openspec' ? 127 : 0, stdout: '', stderr: '' }) };
  const { code, text } = await run(t, root, ['--modules', 'reader', ...YES], { exec });
  assert.equal(code, 1);
  assert.match(text, /OpenSpec is not in .*node_modules/);
});

test('an edited skill file is kept and listed', async (t) => {
  const root = folder(t);
  const args = ['--modules', 'kanban', ...YES];
  await run(t, root, args);
  const skill = '.agents/skills/spectrail-idea/SKILL.md';
  writeFileSync(join(root, skill), 'my own');
  const { code, text } = await run(t, root, args);
  assert.equal(code, 0);
  assert.equal(read(root, skill), 'my own');
  assert.ok(text.includes(skill), text);
});

test('a skill file with Windows line ends is not an edit', async (t) => {
  const root = folder(t);
  await run(t, root, ['--modules', 'reader', ...YES]);
  const skill = '.agents/skills/spectrail-first-specs/SKILL.md';
  writeFileSync(join(root, skill), read(root, skill).replaceAll('\n', '\r\n'));
  assert.doesNotMatch((await run(t, root, ['--modules', 'reader', ...YES])).text, /stay as they are/);
});

test('a .claude/skills entry of the user stays; a folder with the same files is ours', async (t) => {
  const root = folder(t, { '.claude/skills/spectrail-idea/SKILL.md': 'mine' });
  const { text } = await run(t, root, ['--modules', 'kanban', ...YES]);
  assert.equal(read(root, '.claude/skills/spectrail-idea/SKILL.md'), 'mine');
  assert.ok(text.includes('.claude/skills/spectrail-idea'), text);
  const link = join(root, '.claude/skills/spectrail-first-specs');
  rmSync(link);
  const files = ['SKILL.md', 'existing-product.md', 'new-product.md'];
  write(root, Object.fromEntries(files.map((f) => (
    [`.claude/skills/spectrail-first-specs/${f}`, read(root, `.agents/skills/spectrail-first-specs/${f}`)]))));
  assert.doesNotMatch((await run(t, root, ['--modules', 'reader', ...YES])).text, /stay as they are/);
});

test('no links on this system: Claude Code gets a copy', async (t) => {
  const root = folder(t);
  const plan = planSetup(await look(t, root), { modules: ['reader'], tool: 'claude' });
  const symlink = () => { throw Object.assign(new Error('EPERM'), { code: 'EPERM' }); };
  await applySetup(await look(t, root), plan, { exec: fakeExec().exec, log: () => {}, symlink });
  for (const file of ['SKILL.md', 'existing-product.md', 'new-product.md']) {
    const path = `skills/spectrail-first-specs/${file}`;
    assert.equal(read(root, `.claude/${path}`), read(root, `.agents/${path}`));
  }
});

test('OpenSpec 1 with Claude Code: /opsx:idea; a changed file is kept', async (t) => {
  const root = folder(t, openspecCopy('1.14.3'));
  const args = ['--modules', 'kanban', ...YES];
  const { code, calls } = await run(t, root, args, { nodeVersion: 'v22.19.0' });
  assert.equal(code, 0);
  assert.equal(calls.some((c) => c.args.includes('--scope')), false);
  const command = '.claude/commands/opsx/idea.md';
  assert.match(read(root, command), /openspec\/ideas/);
  writeFileSync(join(root, command), 'mine');
  const second = await run(t, root, args);
  assert.equal(second.code, 0);
  assert.equal(read(root, command), 'mine');
  assert.ok(second.text.includes(command));
});

test('.gitignore: adds missing lines only; "node_modules" counts as "node_modules/"', async (t) => {
  const result = async (text) => {
    const root = folder(t, { '.gitignore': text });
    await run(t, root, ['--modules', 'reader', ...YES]);
    return read(root, '.gitignore');
  };
  assert.equal(await result('node_modules\n'), 'node_modules\n.spectrail/\n');
  assert.equal(await result('/node_modules/\n.spectrail'), '/node_modules/\n.spectrail');
  assert.equal(await result('dist\r\n# node_modules/'), 'dist\r\n# node_modules/\r\n.spectrail/\r\nnode_modules/\r\n');
});

test('an existing OpenSpec config keeps its text, also when OpenSpec formats it again', async (t) => {
  const mine = '# Mine\nschema: spec-driven     # keep\n\ncontext: |\n  A   game\n';
  const root = folder(t, { 'openspec/config.yaml': mine });
  assert.equal((await run(t, root, ['--modules', 'reader', ...YES])).code, 0);
  assert.ok(read(root, 'openspec/config.yaml').startsWith(mine));
  assert.equal(config(root).skillsScope, 'project');
  assert.equal(config(root).rules.specs.length, 3);
});

test('a file that the user changes while the question is open keeps the change', async (t) => {
  const root = folder(t, { ...openspecCopy('2.4.2'), 'openspec/config.yaml': 'schema: spec-driven\n', '.gitignore': 'a\n' });
  const exec = fakeExec();
  const ask = {
    modules: async () => ['reader'],
    tool: async () => 'claude',
    confirm: async () => {
      write(root, { 'openspec/config.yaml': 'schema: spec-driven\ncontext: new\n', '.gitignore': 'a\nb\n' });
      return true;
    },
  };
  assert.equal((await run(t, root, [], { exec, ask })).code, 0);
  assert.equal(config(root).context, 'new');
  assert.match(read(root, '.gitignore'), /^a\nb\n/);
});

test('undoFormat keeps the new text when more than skillsScope changed, or when a line cannot be added', () => {
  assert.equal(undoFormat('a:   1\n', 'a: 1\n'), 'a:   1\n');
  assert.equal(undoFormat('a:   1', 'a: 1\nskillsScope: project\n'), 'a:   1\nskillsScope: project\n');
  assert.equal(undoFormat('a:   1\n', 'a: 2\nskillsScope: project\n'), 'a: 2\nskillsScope: project\n');
  assert.equal(undoFormat('a: [\n', 'b: 1\n'), 'b: 1\n');
  assert.equal(undoFormat('a: 1\n', 'b: [\n'), 'b: [\n');
  assert.equal(undoFormat('a: [\n', 'b: [\n'), 'b: [\n');
  assert.equal(undoFormat('{ a:   1 }\n', '{ a: 1, skillsScope: project }\n'), '{ a: 1, skillsScope: project }\n');
});

test('config.yml is used when the project has that; a config that cannot be edited gives lines to paste', async (t) => {
  const setUp = { ...openspecCopy('2.4.2'), '.claude/skills/openspec-propose/SKILL.md': 'x' };
  const yml = folder(t, { ...setUp, 'openspec/config.yml': 'schema: spec-driven\n' });
  assert.equal((await run(t, yml, ['--modules', 'reader', ...YES])).code, 0);
  assert.equal(existsSync(join(yml, 'openspec/config.yaml')), false);
  assert.match(read(yml, 'openspec/config.yml'), /rules:/);

  const root = folder(t, { ...setUp, 'openspec/config.yaml': '{ rules: {} }\n' });
  const { code, text } = await run(t, root, ['--modules', 'reader', ...YES]);
  assert.equal(code, 0);
  assert.equal(read(root, 'openspec/config.yaml'), '{ rules: {} }\n');
  assert.match(text, /under that key/);
  assert.match(text, /Describe what the product does/);
});

test('no openspec/config.yaml, but OpenSpec is set up: the file is made', async (t) => {
  const root = folder(t, { ...openspecCopy('2.4.2'), 'openspec/specs/': '', '.claude/skills/openspec-propose/SKILL.md': 'x' });
  const { calls } = await run(t, root, ['--modules', 'reader', ...YES]);
  assert.equal(calls.length, 1);
  assert.equal(config(root).schema, 'spec-driven');
  assert.equal(config(root).rules.specs.length, 3);
});

test('no terminal and no --yes: exit 1, the message names --modules, --tool and --yes', async (t) => {
  for (const args of [[], ['--modules', 'reader', '--tool', 'claude']]) {
    const root = folder(t);
    const { code, text, asked } = await run(t, root, args, { isTTY: false });
    assert.deepEqual([code, asked, snapshot(root)], [1, [], {}]);
    for (const flag of ['--modules', '--tool', '--yes']) assert.ok(text.includes(flag), text);
  }
});

test('an unknown module or a missing flag value: exit 1, the message lists the four names', async (t) => {
  for (const args of [['--modules', 'reader,nope'], ['--modules'], ['--modules', '--yes'], ['--modules='], ['--modules', ',']]) {
    const root = folder(t);
    const { code, text } = await run(t, root, args);
    assert.deepEqual([code, snapshot(root)], [1, {}]);
    for (const name of NAMES) assert.ok(text.includes(name), text);
  }
  const { code, text } = await add(t, folder(t), []);
  assert.equal(code, 1);
  for (const name of NAMES) assert.ok(text.includes(name), text);
});

test('an unknown tool, or one that this OpenSpec does not have: exit 1, nothing is written', async (t) => {
  for (const [tool, files] of /** @type {[string, Record<string, string>][]} */ ([
    ['nope', {}], ['claude,codex', {}], ['amazon-q', {}], ['minimax-code', openspecCopy('1.14.3')],
  ])) {
    const root = folder(t, files);
    const before = snapshot(root);
    const { code, text, calls } = await run(t, root, ['--modules', 'reader', '--tool', tool, '--yes']);
    assert.deepEqual([code, calls, snapshot(root)], [1, [], before], tool);
    assert.ok(text.includes(tool) && text.includes('github-copilot'), text);
  }
});

test('old Node: exit 1, nothing is written', async (t) => {
  const root = folder(t);
  const { code, text, asked } = await run(t, root, [], { nodeVersion: 'v22.13.0' });
  assert.deepEqual([code, asked, snapshot(root)], [1, [], {}]);
  assert.match(text, /22\.20\.0/);
});

test('an OpenSpec that is too old, or not installed yet: exit 1 before any question', async (t) => {
  const old = await run(t, folder(t, openspecCopy('1.13.0')), []);
  assert.deepEqual([old.code, old.asked], [1, []]);
  assert.match(old.text, /1\.13\.0.*1\.14\.0/s);
  const packageJson = JSON.stringify({ devDependencies: { '@fission-ai/openspec': '^1.14.0' } });
  const missing = await run(t, folder(t, { 'package.json': packageJson, 'yarn.lock': '' }), []);
  assert.deepEqual([missing.code, missing.asked], [1, []]);
  assert.match(missing.text, /yarn install/);
});

test('the home folder is not a project', async (t) => {
  const root = folder(t);
  const { code } = await run(t, root, ['--yes'], { home: root });
  assert.deepEqual([code, snapshot(root)], [1, {}]);
});

test('init on a project with a config: adds the chosen modules, and never replaces the file', async (t) => {
  const root = folder(t);
  await run(t, root, ['--modules', 'reader', ...YES]);
  const before = read(root, 'spectrail.config.mjs');
  assert.equal((await run(t, root, ['--modules', 'kanban', ...YES])).code, 0);
  assert.equal(read(root, 'spectrail.config.mjs'), before
    .replace('defineConfig, reader', 'defineConfig, kanban, reader').replace('    reader(),\n', '    reader(),\n    kanban(),\n'));
});

test('add vocabulary: adds its rules, its skill and its config line, nothing else', async (t) => {
  const root = folder(t);
  await run(t, root, ['--modules', 'reader', ...YES]);
  rmSync(join(root, '.gitignore'));
  const before = snapshot(root);
  const { code, text, calls } = await add(t, root, ['vocabulary', ...YES]);
  assert.equal(code, 0, text);
  assert.deepEqual(calls, []);
  const after = snapshot(root);
  const changed = Object.keys(after).filter((path) => after[path] !== before[path]);
  assert.deepEqual(changed.sort(), [
    '.agents/skills/spectrail-vocabulary/', '.agents/skills/spectrail-vocabulary/SKILL.md',
    '.claude/skills/spectrail-vocabulary', 'openspec/config.yaml', 'spectrail.config.mjs',
  ]);
  assert.match(after['spectrail.config.mjs'], /vocabulary\(\),/);
});

test('add vocabulary ends with the message for the AI', async (t) => {
  const root = folder(t);
  await run(t, root, ['--modules', 'reader', ...YES]);
  const { text } = await add(t, root, ['vocabulary', ...YES]);
  assert.match(text, /^Ask your AI: "Start our dictionary with Spectrail"\nThen run: {4}npx spectrail dev$/m);
  const other = (await add(t, root, ['kanban', ...YES])).text;
  assert.doesNotMatch(other, /Ask your AI/);
  assert.match(other, /Next, run: {8}npx spectrail dev/);
});

test('add takes more than one module, and asks what is missing', async (t) => {
  const root = folder(t);
  await run(t, root, ['--modules', 'reader', ...YES]);
  const { code, asked } = await add(t, root, ['kanban', 'vocabulary'], { answers: { tool: 'claude', confirm: true } });
  assert.deepEqual([code, asked], [0, ['tool', 'confirm']]);
  assert.match(read(root, 'spectrail.config.mjs'), /kanban\(\),\n {4}vocabulary\(\),/);
});

test('add with no config: exit 1, the message says to run init', async (t) => {
  const root = folder(t);
  const { code, text } = await add(t, root, ['vocabulary', ...YES]);
  assert.deepEqual([code, snapshot(root)], [1, {}]);
  assert.match(text, /npx spectrail init/);
});

test('add in a project with @spectrail/<name> packages: the config stays, and the lines are printed', async (t) => {
  const mine = "import { defineConfig } from '@spectrail/core';\nimport { kanban } from '@spectrail/kanban';\n\nexport default defineConfig({\n  plugins: [\n    kanban({ ideasDir: 'docs/ideas' }),\n  ],\n});\n";
  const root = folder(t, { 'package.json': '{}', 'spectrail.config.mjs': mine });
  const { code, text } = await add(t, root, ['vocabulary', 'kanban', ...YES]);
  assert.equal(code, 0, text);
  assert.equal(read(root, 'spectrail.config.mjs'), mine);
  assert.ok(text.includes("import { vocabulary } from 'spectrail';\nvocabulary()"), text);
  assert.match(read(root, '.agents/skills/spectrail-idea/SKILL.md'), /docs\/ideas/);
});

test('add of a module that preset() switches off: the message says that `pen: false` has to go', async (t) => {
  const mine = "import { defineConfig, preset } from 'spectrail';\nexport default defineConfig({ plugins: preset({ pen: false }) });\n";
  const root = folder(t, { 'spectrail.config.mjs': mine, 'ui/a.pen': '' });
  const { code, text } = await add(t, root, ['pen', ...YES]);
  assert.equal(code, 0, text);
  assert.equal(read(root, 'spectrail.config.mjs'), mine);
  assert.match(text, /`pen: false`.*`pen: \{ designDir: 'ui' \}`/s);
});

test('end text has /openspec-propose with OpenSpec 2 and /opsx:propose with 1', async (t) => {
  const text = async (files) => (await run(t, folder(t, files), ['--modules', 'reader', ...YES])).text;
  assert.match(await text({}), /\/openspec-propose/);
  assert.match(await text(openspecCopy('1.14.3')), /\/opsx:propose/);
});

test('a tool other than Claude Code: the end text says where the skills are', async (t) => {
  const line = 'Skills are in .agents/skills/. If your tool does not read that folder, it still gets the rules in openspec/config.yaml.';
  const run1 = async (tool) => (await run(t, folder(t), ['--modules', 'reader', '--tool', tool, '--yes'])).text;
  assert.ok((await run1('cursor')).includes(line));
  assert.ok(!(await run1('claude')).includes(line));
});

test('a file of the user that links outside the project is not written through', async (t) => {
  const other = folder(t, { ignore: 'mine', 'spectrail.config.mjs': 'export default {};\n' });
  const root = folder(t);
  symlinkSync(join(other, 'ignore'), join(root, '.gitignore'));
  symlinkSync(join(other, 'spectrail.config.mjs'), join(root, 'spectrail.config.mjs'));
  const before = snapshot(other);
  const { code, text } = await run(t, root, ['--modules', 'reader', ...YES]);
  assert.equal(code, 0, text);
  assert.deepEqual(snapshot(other), before);
  assert.match(text, /\.gitignore/);
});

test('--help prints the usage and does nothing', async (t) => {
  for (const command of [runInit, runAdd]) {
    const root = folder(t);
    const { code, text } = await run(t, root, ['--help'], { command });
    assert.deepEqual([code, snapshot(root)], [0, {}]);
    for (const part of ['--tool', '--yes', ...NAMES]) assert.ok(text.includes(part), text);
  }
});

test('both command line files have init and add', () => {
  // npm links the `spectrail` program of @spectrail/core, not the one of this package.
  for (const bin of ['core', 'spectrail']) {
    const file = fileURLToPath(new URL(`../packages/${bin}/bin/spectrail.mjs`, import.meta.url));
    const usage = execFileSync(process.execPath, [file, '--help'], { encoding: 'utf8' });
    assert.match(usage, /^ {2}init /m);
    assert.match(usage, /^ {2}add /m);
  }
});

test('exec passes extra environment values, and OpenSpec cannot reach the Codex prompts in home', async (t) => {
  const { stdout } = await realExec(process.execPath, ['-p', 'process.env.CODEX_HOME'], { cwd: folder(t), env: { CODEX_HOME: 'x' } });
  assert.equal(stdout.trim(), 'x');
  const root = realpathSync(folder(t));
  const { calls } = await run(t, root, ['--modules', 'reader', '--tool', 'codex', '--yes']);
  assert.ok(calls[1].options.env.CODEX_HOME.startsWith(root));
});

test('a failed step still prints what was kept and what to do by hand', async (t) => {
  const root = folder(t, { '.agents/skills/spectrail-idea/SKILL.md': 'mine', 'spectrail.config.mjs': 'export default {};\n' });
  const { code, text } = await run(t, root, ['--modules', 'kanban', ...YES], { exec: fakeExec({ fail: () => true }) });
  assert.equal(code, 1);
  assert.match(text, /stay as they are:\n {2}\.agents\/skills\/spectrail-idea\/SKILL\.md/);
  assert.match(text, /import \{ kanban \} from 'spectrail'/);
  assert.match(text, /ERROR: This command failed/);
});

test('a config with its own openspecDir or root: stops before any write, with the steps by hand', async (t) => {
  const file = (line, head = '') => `import { defineConfig, reader } from 'spectrail';\n${head}\nexport default defineConfig({\n${line}\n  plugins: [\n    reader(),\n  ],\n});\n`;
  for (const [text, name] of [
    [file("  openspecDir: 'docs/openspec',"), 'openspecDir'], [file("  'root': '../..',"), 'root'],
    [file('  openspecDir,', "const openspecDir = 'x';"), 'openspecDir'],
    ["export default () => ({ root: '..' });\n", 'root'],
  ]) {
    const root = folder(t, { 'spectrail.config.mjs': text, 'docs/openspec/config.yaml': 'schema: spec-driven\n' });
    const before = snapshot(root);
    for (const result of [await add(t, root, ['vocabulary', ...YES]), await run(t, root, ['--modules', 'vocabulary', ...YES])]) {
      assert.deepEqual([result.code, result.calls, snapshot(root)], [1, [], before], text);
      assert.ok(result.text.includes(`\`${name}\``), result.text);
      assert.match(result.text, /import \{ vocabulary \} from 'spectrail'/);
      assert.match(result.text, /Use the approved terms of `openspec\/dictionary\.md`/);
      assert.match(result.text, /skills\/spectrail-vocabulary/);
      assert.match(result.text, /\{\{DICTIONARY\}\}/);
    }
  }
  // The usual folders, and a `root` of another object, are fine.
  for (const line of ["  root: '.',\n  openspecDir: './openspec',", "  other: { root: 'x' },"]) {
    assert.equal((await add(t, folder(t, { 'spectrail.config.mjs': file(line) }), ['vocabulary', ...YES])).code, 0);
  }
});

test('a config in a subfolder: init stops before any question and names it', async (t) => {
  const root = folder(t, { 'web/app/spectrail.config.mjs': 'x', 'node_modules/a/spectrail.config.mjs': 'x', '.old/spectrail.config.js': 'x' });
  const { code, asked, text } = await run(t, root, []);
  assert.deepEqual([code, asked], [1, []]);
  assert.match(text, /web\/app\/spectrail\.config\.mjs/);
  assert.doesNotMatch(text, /node_modules|\.old/);
  assert.equal((await run(t, folder(t, { 'node_modules/a/spectrail.config.mjs': 'x' }), ['--yes'])).code, 0);
});

test('a package inside a workspace: stops before any question and names the workspace root', async (t) => {
  const inside = { 'apps/web/package.json': '{}' };
  for (const files of [{ 'pnpm-workspace.yaml': '' }, { 'package.json': '{"workspaces":["apps/*"]}' }]) {
    const root = folder(t, { ...files, ...inside });
    const { code, asked, text } = await run(t, join(root, 'apps/web'), []);
    assert.deepEqual([code, asked], [1, []]);
    assert.ok(text.includes(root), text);
  }
  // Its own lock file, its own workspace, or a parent that is no workspace: go on.
  for (const files of [
    { 'pnpm-workspace.yaml': '', 'apps/web/pnpm-lock.yaml': '' }, { 'pnpm-workspace.yaml': '', 'apps/web/pnpm-workspace.yaml': '' },
    { 'package.json': '{}' },
  ]) assert.equal((await run(t, join(folder(t, { ...inside, ...files }), 'apps/web'), ['--yes'])).code, 0);
});

test("Yarn Plug'n'Play: stops before any question, with the exact setting", async (t) => {
  const yarn4 = { 'package.json': '{"packageManager":"yarn@4.1.0"}' };
  for (const files of [{ '.pnp.cjs': '' }, yarn4, { 'yarn.lock': '__metadata:\n  version: 8\n' }, { ...yarn4, '.yarnrc.yml': 'nodeLinker: pnp\n' }]) {
    const { code, asked, text } = await run(t, folder(t, files), []);
    assert.deepEqual([code, asked], [1, []]);
    assert.match(text, /nodeLinker: node-modules/);
    assert.match(text, /\.yarnrc\.yml/);
  }
  assert.equal((await run(t, folder(t, { ...yarn4, '.yarnrc.yml': 'nodeLinker: "node-modules"\n' }), ['--yes'])).code, 0);
});

test('only commands run: the file list is not empty, and names what OpenSpec writes', async (t) => {
  const root = folder(t);
  await run(t, root, ['--modules', 'reader', ...YES]);
  rmSync(join(root, '.claude/skills/openspec-propose'), { recursive: true });
  const { text } = await run(t, root, ['--modules', 'reader', ...YES]);
  assert.match(text, /changed:\n {2}~ openspec\/, .*\.claude\/ +written by OpenSpec\nThese commands/);
});

test('a write is one step: the mode stays, a link in the project stays a link, nothing is left over', async (t) => {
  const root = folder(t, { 'shared/ignore': 'a\n', 'spectrail.config.mjs': '' });
  await run(t, root, ['--modules', 'reader', ...YES]);
  rmSync(join(root, '.gitignore'));
  symlinkSync('shared/ignore', join(root, '.gitignore'));
  chmodSync(join(root, 'openspec/config.yaml'), 0o640);
  const before = statSync(join(root, 'openspec/config.yaml'));
  assert.equal((await run(t, root, ['--modules', 'kanban', ...YES])).code, 0);
  const after = statSync(join(root, 'openspec/config.yaml'));
  assert.equal(after.mode, before.mode);
  assert.notEqual(after.ino, before.ino, 'a new file took the place of the old one');
  assert.equal(snapshot(root)['.gitignore'], '-> shared/ignore');
  assert.equal(read(root, 'shared/ignore'), 'a\n.spectrail/\nnode_modules/\n');
  assert.deepEqual(Object.keys(snapshot(root)).filter((path) => path.includes('.tmp')), []);
});

test('a copy for Claude Code that stopped halfway is completed', async (t) => {
  const root = folder(t, { '.claude/skills/spectrail-first-specs/': '' });
  const { text } = await run(t, root, ['--modules', 'reader', ...YES]);
  assert.doesNotMatch(text, /stay as they are/);
  assert.match(read(root, '.claude/skills/spectrail-first-specs/SKILL.md'), /^---/);
});
