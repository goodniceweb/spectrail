// Detection for `spectrail init`: what the project has, and the modules on offer.
import assert from 'node:assert/strict';
import {
  chmodSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { test } from 'node:test';
import { detect } from '../packages/spectrail/src/detect.mjs';
import { exec as realExec, userEnv, windowsCommand } from '../packages/spectrail/src/exec.mjs';
import { MODULES } from '../packages/spectrail/src/modules.mjs';

/** A temporary folder with the given files. A name that ends with `/` is an empty folder.
 * @param {any} t @param {Record<string, string>} [files] */
function folder(t, files = {}) {
  const root = mkdtempSync(join(tmpdir(), 'spectrail-detect-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) {
    const file = join(root, name);
    mkdirSync(name.endsWith('/') ? file : dirname(file), { recursive: true });
    if (!name.endsWith('/')) writeFileSync(file, content);
  }
  return root;
}

// A fake `exec`: the version of the `openspec` on the PATH, or no such command.
function fakeExec(version = null) {
  const calls = [];
  const exec = async (command, args, options) => {
    calls.push([command, args, options]);
    return version
      ? { code: 0, stdout: `${version}\n`, stderr: '' }
      : { code: 127, stdout: '', stderr: 'not found' };
  };
  return { exec, calls };
}

const look = (t, root, { exec = fakeExec().exec, home = folder(t), env = {} } = {}) =>
  detect(root, { exec, env, home });

const copy = (version) => ({
  'node_modules/@fission-ai/openspec/package.json': JSON.stringify({ name: '@fission-ai/openspec', version }),
});

test('empty folder: no package.json, npm, no openspec, no pen', async (t) => {
  const root = folder(t);
  const { toolSetup, ...found } = await look(t, root);
  assert.deepEqual(found, {
    root,
    packageJson: null,
    packageManager: 'npm',
    pnpmWorkspace: false,
    openspec: { dir: false, version: null, installed: false, legacyCommands: false },
    pen: { dir: null, files: [], otherDirs: [] },
    tools: [],
    config: { file: null, modules: [] },
    configsBelow: [],
    yarn: null,
    pnp: false,
    workspaceRoot: null,
  });
  assert.equal(toolSetup('claude'), false);
  assert.deepEqual(readdirSync(root), []);
});

test('the lock file or the packageManager field gives the package manager', async (t) => {
  const manager = async (files) => (await look(t, folder(t, files))).packageManager;
  assert.equal(await manager({ 'package-lock.json': '' }), 'npm');
  assert.equal(await manager({ 'pnpm-lock.yaml': '' }), 'pnpm');
  assert.equal(await manager({ 'yarn.lock': '' }), 'yarn');
  assert.equal(await manager({ 'bun.lock': '' }), 'bun');
  assert.equal(await manager({ 'bun.lockb': '' }), 'bun');
  assert.equal(await manager({ 'package.json': '{"packageManager":"yarn@4.1.0+sha224.abc"}' }), 'yarn');
  assert.equal(await manager({ 'package.json': '{"packageManager":"pnpm@9.0.0"}', 'yarn.lock': '' }), 'pnpm');
  assert.equal(await manager({ 'package.json': '{"packageManager":"other@1"}', 'yarn.lock': '' }), 'yarn');
  assert.equal(await manager({ 'sub/yarn.lock': '' }), 'npm');
});

test('package.json and the pnpm workspace file', async (t) => {
  const found = await look(t, folder(t, { 'package.json': '\uFEFF{"name":"x"}', 'pnpm-workspace.yaml': '' }));
  assert.deepEqual(found.packageJson, { name: 'x' });
  assert.equal(found.pnpmWorkspace, true);
});

test('a package.json that cannot be read as an object is an error that names the file', async (t) => {
  for (const text of ['{ nope', '', 'null', '[]']) {
    const root = folder(t, { 'package.json': text });
    await assert.rejects(look(t, root), (/** @type {Error} */ err) => err.message.includes(join(root, 'package.json')));
  }
});

test('openspec version: the copy in the project wins over the one on the PATH', async (t) => {
  const { exec, calls } = fakeExec('1.14.1');
  const found = await look(t, folder(t, { ...copy('2.4.2'), 'openspec/': '' }), { exec });
  assert.deepEqual(found.openspec, { dir: true, version: '2.4.2', installed: true, legacyCommands: false });
  assert.equal(calls.length, 0);
});

test('a copy of openspec in a parent folder counts as the project copy', async (t) => {
  const root = folder(t, { ...copy('1.14.3'), 'app/': '' });
  const found = await look(t, join(root, 'app'));
  assert.equal(found.openspec.installed, true);
  assert.equal(found.openspec.version, '1.14.3');
});

test('a package.json of the installed openspec that is not JSON is an error that names the file', async (t) => {
  const name = 'node_modules/@fission-ai/openspec/package.json';
  const root = folder(t, { [name]: '{ nope' });
  await assert.rejects(look(t, root), (/** @type {Error} */ err) => err.message.includes(join(root, name)));
});

test('openspec on the PATH, but no openspec/ folder: a new project', async (t) => {
  const { exec, calls } = fakeExec('1.14.1');
  const root = folder(t);
  const found = await look(t, root, { exec });
  assert.deepEqual(found.openspec, { dir: false, version: '1.14.1', installed: false, legacyCommands: false });
  assert.deepEqual(calls, [['openspec', ['--version'], { cwd: root }]]);
});

test('legacy /opsx commands in the project', async (t) => {
  const found = await look(t, folder(t, { '.claude/commands/opsx/idea.md': '' }));
  assert.equal(found.openspec.legacyCommands, true);
});

test('design/ has 2 .pen files, web/ has 1: dir is design, otherDirs is ["web"]', async (t) => {
  const found = await look(t, folder(t, { 'web/c.pen': '', 'design/b.pen': '', 'design/a.pen': '' }));
  assert.deepEqual(found.pen, {
    dir: 'design',
    files: ['design/a.pen', 'design/b.pen', 'web/c.pen'],
    otherDirs: ['web'],
  });
});

test('.lib.pen files count only to break a tie, then the alphabet decides', async (t) => {
  const dir = async (names) => (await look(t, folder(t, Object.fromEntries(names.map((n) => [n, '']))))).pen.dir;
  assert.equal(await dir(['a/x.lib.pen', 'a/y.lib.pen', 'b/x.pen']), 'b');
  assert.equal(await dir(['a/x.pen', 'b/x.pen', 'b/y.lib.pen']), 'b');
  assert.equal(await dir(['b/x.pen', 'a/x.pen']), 'a');
  assert.equal(await dir(['ui/design/x.lib.pen']), 'ui/design');
});

test('a .pen file in the root gives dir "."', async (t) => {
  const found = await look(t, folder(t, { 'app.pen': '' }));
  assert.deepEqual(found.pen, { dir: '.', files: ['app.pen'], otherDirs: [] });
});

test('node_modules, .git, build, dist, _build, deps, Pods and .dart_tool are not searched', async (t) => {
  const skipped = ['node_modules', '.git', 'build', 'dist', '_build', 'deps', 'Pods', '.dart_tool'];
  const files = Object.fromEntries(skipped.flatMap((d) => [[`${d}/x.pen`, ''], [`sub/${d}/x.pen`, '']]));
  const found = await look(t, folder(t, files));
  assert.deepEqual(found.pen, { dir: null, files: [], otherDirs: [] });
});

test('a broken link and a folder without read rights do not stop the search', async (t) => {
  const root = folder(t, { 'design/a.pen': '', 'locked/b.pen': '' });
  const outside = folder(t, { 'c.pen': '' });
  symlinkSync(join(root, 'nothing'), join(root, 'broken.pen'));
  symlinkSync(outside, join(root, 'linked'));
  chmodSync(join(root, 'locked'), 0o000);
  // Back to 755 at once: the folder must be removable after the test.
  const found = await look(t, root).finally(() => chmodSync(join(root, 'locked'), 0o755));
  // The administrator can read all folders.
  const locked = process.getuid?.() === 0 ? ['locked/b.pen'] : [];
  assert.deepEqual(found.pen.files, ['design/a.pen', ...locked]);
});

test('folders with a name that starts with "." are not searched', async (t) => {
  const found = await look(t, folder(t, {
    'design/a.pen': '', '.worktrees/x/design/a.pen': '', '.worktrees/x/design/b.pen': '', 'sub/.cache/c.pen': '',
  }));
  assert.deepEqual(found.pen, { dir: 'design', files: ['design/a.pen'], otherDirs: [] });
});

test('tools come from the folders of the project, not of home', async (t) => {
  const root = folder(t, { '.gemini/': '', '.claude/': '', '.cursor': 'a file', '.codex/': '' });
  assert.deepEqual((await look(t, root)).tools, ['claude', 'codex', 'gemini']);
  const home = folder(t, { '.codex/': '', '.gemini/': '' });
  assert.deepEqual((await look(t, folder(t), { home })).tools, []);
});

test('a config with preset( has all four modules; else the plugins it calls', async (t) => {
  const modules = async (text) => (await look(t, folder(t, { 'spectrail.config.mjs': text }))).config.modules;
  const all = ['reader', 'pen', 'kanban', 'vocabulary'];
  const head = "import { preset } from 'spectrail';\n";
  const preset = (args) => modules(`${head}export default { plugins: preset(${args}) };`);
  assert.deepEqual(await preset('{ kanban: false }'), ['reader', 'pen', 'vocabulary']);
  assert.deepEqual(await preset("{ pen: { uiSpecs: ['a/**'] }, vocabulary: false }"), ['reader', 'pen', 'kanban']);
  assert.deepEqual(await preset("{ pen: { uiSpecs: files('a') }, 'kanban' : false }"), ['reader', 'pen', 'vocabulary']);
  assert.deepEqual(await preset('{\n // kanban: false\n /* pen: false */\n title: "reader: false" }'), all);
  // Outside the call it switches nothing off; a plugin that is added again is on.
  assert.deepEqual(await modules(`${head}const a = { kanban: false }; export default { plugins: preset() };`), all);
  assert.deepEqual(await modules("import { kanban, preset } from 'spectrail'; export default { plugins: [preset({ kanban: false }), kanban()] };"), all);
  assert.deepEqual(await modules(`${head}export default { plugins: [...preset()] };`), all);
  // A `preset` from another place is not ours.
  assert.deepEqual(await modules("import { preset } from './mine.mjs'; export default { plugins: preset() };"), []);
  assert.deepEqual(await modules([
    "import { kanban, pen, reader, vocabulary } from 'spectrail';",
    '// vocabulary() is off',
    '/* preset() */',
    "export default { title: 'preset() and pen()', repo: { url: 'https://x.test/y' },",
    "  plugins: [kanban(), reader ({ a: 1 }), myreader()] };",
  ].join('\n')), ['reader', 'kanban']);
});

test('a plugin is on only when it is imported from spectrail and called', async (t) => {
  const modules = async (text) => (await look(t, folder(t, { 'spectrail.config.mjs': text }))).config.modules;
  assert.deepEqual(await modules([
    "import { kanban as board } from 'spectrail';",
    "import { pen } from '@spectrail/pen';",
    "import { reader } from './reader.mjs';",
    'export default { plugins: [board(), pen(), reader(), x.vocabulary()], hooks: { vocabulary() {} } };',
  ].join('\n')), ['pen', 'kanban']);
});

test('config.file is the full path; .mjs wins over .js', async (t) => {
  const call = (name) => `import { ${name} } from 'spectrail';\n${name}();`;
  const root = folder(t, { 'spectrail.config.js': call('reader'), 'spectrail.config.mjs': call('pen') });
  assert.deepEqual((await look(t, root)).config, { file: join(root, 'spectrail.config.mjs'), modules: ['pen'] });
  const js = folder(t, { 'spectrail.config.js': call('reader') });
  assert.deepEqual((await look(t, js)).config, { file: join(js, 'spectrail.config.js'), modules: ['reader'] });
});

test('the modules: order, titles, descriptions, packages and options', () => {
  assert.deepEqual(MODULES.map((m) => [m.name, m.title]), [
    ['reader', 'Readable specs'],
    ['pen', 'Designs next to specs'],
    ['kanban', 'Progress board'],
    ['vocabulary', 'Shared vocabulary'],
  ]);
  assert.deepEqual(MODULES.map((m) => m.description), [
    'Browse your specs as a website instead of opening Markdown files one by one. Every requirement gets its own link you can share.',
    'Draw screens in pen.dev, a design tool your AI can use too. Each screen appears beside the requirement it belongs to, and you see which screens have no spec and which UI requirements have no design. Needs a pen.dev account.',
    'See every idea and change as a card, from "exploring" to "done". Cards move by themselves as your AI finishes tasks. You never update it.',
    'Agree on one word for each thing: always "player", never "user" or "member". You and your AI stop talking past each other, and Spectrail flags the words you ruled out. The idea comes from Domain-Driven Design.',
  ]);
  const found = /** @type {any} */ ({ pen: { dir: 'design', files: ['design/a.pen'] } });
  assert.deepEqual(MODULES.map((m) => m.packages), [[], ['@pen.dev/cli'], [], []]);
  assert.deepEqual(MODULES.map((m) => m.options(found)), [{}, { designDir: 'design' }, {}, {}]);
  assert.deepEqual(MODULES.map((m) => m.make().name), ['reader', 'pen', 'kanban', 'vocabulary']);
});

test('preselect: reader and kanban on, pen only with a .pen file, vocabulary off', async (t) => {
  const on = async (files) => {
    const found = await look(t, folder(t, files));
    return MODULES.filter((m) => m.preselect(found)).map((m) => m.name);
  };
  assert.deepEqual(await on({}), ['reader', 'kanban']);
  assert.deepEqual(await on({ 'design/a.pen': '' }), ['reader', 'pen', 'kanban']);
});

const skill = (dir, name = 'openspec-propose') => ({ [`${dir}/skills/${name}/SKILL.md`]: '' });

test('toolSetup("claude") is true with .claude/skills/openspec-propose in the project or in home', async (t) => {
  const setup = async (files, homeFiles = {}, env = {}) => {
    const found = await look(t, folder(t, files), { home: folder(t, homeFiles), env });
    return found.toolSetup('claude');
  };
  assert.equal(await setup(skill('.claude')), true);
  assert.equal(await setup({}, skill('.claude')), true);
  assert.equal(await setup({}), false);
  // Claude Code does not read the shared folder, and other skills are not OpenSpec skills.
  assert.equal(await setup(skill('.agents'), skill('.agents')), false);
  assert.equal(await setup(skill('.claude', 'spectrail-idea')), false);
  assert.equal(await setup({ '.claude/skills/openspec-propose/': '' }), false);
  const config = folder(t, { 'skills/openspec-explore/SKILL.md': '' });
  assert.equal(await setup({}, {}, { CLAUDE_CONFIG_DIR: config }), true);
});

test('toolSetup: codex, cursor and gemini read their own folder and the shared one', async (t) => {
  for (const tool of ['codex', 'cursor', 'gemini']) {
    for (const dir of [`.${tool}`, '.agents']) {
      assert.equal((await look(t, folder(t, skill(dir)))).toolSetup(tool), true, `${tool} ${dir}`);
      const home = folder(t, skill(dir, 'openspec'));
      assert.equal((await look(t, folder(t), { home })).toolSetup(tool), true, `${tool} home ${dir}`);
    }
    assert.equal((await look(t, folder(t, skill('.claude')))).toolSetup(tool), false);
  }
});

test('toolSetup and detect cope with a file or a looping link in place of a folder', async (t) => {
  const files = Object.fromEntries(['claude', 'cursor', 'codex', 'gemini', 'agents'].map((d) => [`.${d}`, 'a file']));
  const withFiles = await look(t, folder(t, files), { home: folder(t, files) });
  const loops = (names) => {
    const root = folder(t);
    for (const name of names) symlinkSync(name, join(root, name));
    return root;
  };
  const names = ['.claude', '.codex', '.agents', 'openspec'];
  const withLoops = await look(t, loops(names), { home: loops(names) });
  assert.equal(withLoops.openspec.dir, false);
  assert.deepEqual(withLoops.tools, []);
  for (const tool of ['claude', 'cursor', 'codex', 'gemini']) {
    assert.equal(withFiles.toolSetup(tool), false, `file ${tool}`);
    assert.equal(withLoops.toolSetup(tool), false, `loop ${tool}`);
  }
});

test('exec gives the exit code and the output, in the folder cwd', async (t) => {
  const cwd = folder(t, { 'here.txt': '' });
  const script = "console.log(require('node:fs').readdirSync('.').join()); console.error('bad'); process.exit(3)";
  assert.deepEqual(await realExec(process.execPath, ['-e', script], { cwd }), {
    code: 3, stdout: 'here.txt\n', stderr: 'bad\n',
  });
});

test('exec does not interpret the arguments', async (t) => {
  const args = ['a b', '$HOME', '; echo no', '"quoted"', '*'];
  const script = 'process.stdout.write(JSON.stringify(process.argv.slice(1)))';
  const result = await realExec(process.execPath, ['-e', script, ...args], { cwd: folder(t) });
  assert.deepEqual(JSON.parse(result.stdout), args);
});

test('exec: a command that is not found gives a nonzero code', async (t) => {
  const result = await realExec('spectrail-no-such-command', [], { cwd: folder(t) });
  assert.notEqual(result.code, 0);
  assert.match(result.stderr, /spectrail-no-such-command/);
});

test('the PATH of a command does not have the npx cache', () => {
  const npx = join('/home/u/.npm', '_npx', 'abc', 'node_modules', '.bin');
  assert.equal(userEnv({ PATH: [npx, '/usr/bin'].join(delimiter), A: '1' }).PATH, '/usr/bin');
  assert.equal(userEnv({ Path: npx }).Path, '');
});

test('Windows: a .cmd file runs through cmd.exe with quoted arguments', (t) => {
  const bin = folder(t, { 'npm.cmd': '', 'node.exe': '' });
  const env = { Path: `;relative;${bin}`, PATHEXT: '.exe;.cmd', ComSpec: 'cmd.exe' };
  const cmd = windowsCommand('npm', ['i', 'spectrail@^1 || 2', 'C:\\dir\\'], env);
  assert.equal(cmd.file, 'cmd.exe');
  assert.deepEqual(cmd.args, [
    '/d', '/s', '/c', `""${join(bin, 'npm.cmd')}" "i" "spectrail@^1 || 2" "C:\\dir\\\\""`,
  ]);
  assert.equal(cmd.windowsVerbatimArguments, true);
  assert.deepEqual(windowsCommand('node', ['-v'], env), { file: join(bin, 'node.exe'), args: ['-v'] });
  assert.equal(windowsCommand('missing', [], env), null);
  for (const bad of ['a"b', '%PATH%', 'a!b', 'a\nb']) {
    assert.throws(() => windowsCommand('npm', [bad], env), /cannot be passed/);
  }
});

test('toolSetup looks in the real folder of a tool: GitHub Copilot uses .github', async (t) => {
  const found = await look(t, folder(t, { '.github/skills/openspec-propose/SKILL.md': '' }));
  assert.equal(found.toolSetup('github-copilot'), true);
  assert.equal(found.toolSetup('cursor'), false);
});

test('toolSetup counts the command files of OpenSpec, but not ours and not the old ones', async (t) => {
  const setup = async (file, tool) => (await look(t, folder(t, { [file]: '' }))).toolSetup(tool);
  assert.equal(await setup('.claude/commands/opsx/propose.md', 'claude'), true);
  assert.equal(await setup('.cursor/commands/opsx-propose.md', 'cursor'), true);
  assert.equal(await setup('.kilo/command/opsx-propose.md', 'kilocode'), true);
  assert.equal(await setup('.cospec/openspec/commands/opsx-propose.md', 'costrict'), true);
  assert.equal(await setup('.claude/commands/opsx/idea.md', 'claude'), false);
  assert.equal(await setup('.claude/commands/openspec/apply.md', 'claude'), false);
  assert.equal(await setup('.cursor/commands/openspec-apply.md', 'cursor'), false);
  assert.equal(await setup('.agents/workflows/opsx-propose.md', 'codex'), false);
});
