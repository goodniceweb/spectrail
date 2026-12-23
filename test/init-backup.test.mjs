// `openspec init` can delete and rewrite files. What the user had is the same after it.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import {
  chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, truncateSync, unlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import * as files from '../packages/spectrail/src/files.mjs';
import { fakeExec, folder, openspecCopy, openspecInit, runWith, snapshot, write } from './helpers/init-project.mjs';

const STATE = 'node_modules/.spectrail';
const ARGS = ['--modules', 'reader', '--tool', 'claude', '--yes'];
const CONFIG = '# Mine\nschema: spec-driven     # keep\n';
const run = (t, root, options) => runWith(t, root, ARGS, options);
const read = (root, path) => readFileSync(join(root, path), 'utf8');
const inits = (calls) => calls.filter((c) => c.args.includes('init')).length;

// The files of a user, and an `openspec init` that deletes and rewrites them.
const MINE = {
  '.cursor/commands/openspec-review.md': 'my review',
  '.github/prompts/openspec-x.prompt.md': 'my prompt',
  '.opencode/command/opsx-y.md': 'my command',
  '.clinerules/workflows/openspec-z.md': 'my workflow',
  'openspec/AGENTS.md': 'my agents',
  'openspec/specs/a/spec.md': 'my spec',
  '.claude/commands/opsx/propose.md': 'my edit',
  'CLAUDE.md': 'a\n<!-- OPENSPEC:START -->\nb\n<!-- OPENSPEC:END -->\n',
};
const DELETED = Object.keys(MINE).slice(0, 5);
const CHANGED = ['.claude/commands/opsx/propose.md', 'CLAUDE.md'];
function destroy(cwd) {
  for (const path of DELETED) unlinkSync(join(cwd, path));
  for (const path of CHANGED) writeFileSync(join(cwd, path), 'from OpenSpec');
}
// The commands do not count as setup when the tool is another one, so OpenSpec runs.
const CODEX = ['--modules', 'reader', '--tool', 'codex', '--yes'];

function assertMine(root, except = []) {
  for (const [path, text] of Object.entries(MINE)) if (!except.includes(path)) assert.equal(read(root, path), text, path);
}

test('files that OpenSpec deletes or rewrites are put back and listed; its new files stay', async (t) => {
  const root = folder(t, MINE);
  writeFileSync(join(root, '.cursor/commands/openspec-review.md'), Buffer.from([0, 255, 1]));
  chmodSync(join(root, '.cursor/commands/openspec-review.md'), 0o755);
  const exec = fakeExec({ init: (cwd, args) => { destroy(cwd); openspecInit(cwd, args); write(cwd, { '.codex/new.md': 'new' }); } });
  const { code, text } = await runWith(t, root, CODEX, { exec });
  assert.equal(code, 0, text);
  assert.equal(inits(exec.calls), 1);
  assertMine(root, ['.cursor/commands/openspec-review.md']);
  assert.deepEqual(readFileSync(join(root, '.cursor/commands/openspec-review.md')), Buffer.from([0, 255, 1]));
  assert.equal(statSync(join(root, '.cursor/commands/openspec-review.md')).mode & 0o777, 0o755);
  assert.equal(read(root, '.codex/new.md'), 'new');
  const list = text.slice(text.indexOf('put them back'), text.indexOf('The replaced versions'));
  for (const path of [...DELETED, ...CHANGED]) assert.ok(list.includes(path), path);
  assert.ok(!list.includes('openspec/specs/a/spec.md'));
  assert.equal(existsSync(join(root, STATE, 'backup')), false, 'the backup is gone');
  assert.equal(existsSync(join(root, STATE, 'unfinished.json')), false);
});

test('links: the link is put back, and a file behind a link in the project too', async (t) => {
  const root = folder(t, { 'docs/claude.md': MINE['CLAUDE.md'], 'ai/commands/openspec-a.md': 'mine', '.cursor/': '', '.claude/skills/': '' });
  symlinkSync('docs/claude.md', join(root, 'CLAUDE.md'));
  symlinkSync('../ai/commands', join(root, '.cursor/commands'));
  symlinkSync('../../ai', join(root, '.claude/skills/mine'));
  const before = snapshot(root);
  const init = (cwd, args) => {
    writeFileSync(join(cwd, 'CLAUDE.md'), 'changed');
    unlinkSync(join(cwd, '.cursor/commands/openspec-a.md'));
    unlinkSync(join(cwd, '.claude/skills/mine'));
    openspecInit(cwd, args);
  };
  assert.equal((await run(t, root, { exec: fakeExec({ init }) })).code, 0);
  const after = snapshot(root);
  for (const path of Object.keys(before)) assert.equal(after[path], before[path], path);
});

test('OpenSpec with commands only: it is set up, so it does not run again over edited commands', async (t) => {
  const root = folder(t, { ...openspecCopy('1.14.3'), 'openspec/config.yaml': CONFIG, '.claude/commands/opsx/propose.md': 'my edit' });
  const { code, calls } = await run(t, root);
  assert.deepEqual([code, inits(calls)], [0, 0]);
  assert.equal(read(root, '.claude/commands/opsx/propose.md'), 'my edit');
});

test('OpenSpec fails after one skill: the files are back, and the next run does the step again', async (t) => {
  const root = folder(t, { ...MINE, 'openspec/config.yaml': CONFIG });
  const init = (cwd, args) => {
    destroy(cwd);
    openspecInit(cwd, args);
    return { code: 1, stdout: '', stderr: 'boom' };
  };
  const first = await runWith(t, root, CODEX, { exec: fakeExec({ init }) });
  assert.equal(first.code, 1);
  assert.match(first.text, /boom/);
  assert.ok(first.text.includes('.cursor/commands/openspec-review.md'), 'the list is there after an error too');
  assertMine(root);
  assert.ok(read(root, 'openspec/config.yaml').startsWith(CONFIG));
  assert.equal(existsSync(join(root, STATE, 'backup')), false);

  const second = await runWith(t, root, CODEX);
  assert.deepEqual([second.code, inits(second.calls)], [0, 1]);
  assert.equal(existsSync(join(root, STATE, 'unfinished.json')), false);
  assert.equal(inits((await runWith(t, root, CODEX)).calls), 0);
});

test('the tool list of OpenSpec 2: a second tool keeps the new list, a failed setup restores the old one', async (t) => {
  const list = '.agents/skills/.openspec-target';
  for (const [failed, expected] of /** @type {const} */ ([[false, 'cursor\ncodex\n'], [true, 'cursor\n']])) {
    const root = folder(t, { ...MINE, [list]: 'cursor\n' });
    const init = (cwd, args) => {
      destroy(cwd);
      openspecInit(cwd, args);
      writeFileSync(join(cwd, list), 'cursor\ncodex\n');
      return failed ? { code: 1, stdout: '', stderr: 'boom' } : undefined;
    };
    const { code, text } = await runWith(t, root, CODEX, { exec: fakeExec({ init }) });
    assert.equal(code, failed ? 1 : 0, text);
    assert.equal(read(root, list), expected);
    // Only the folder with the replaced versions can name it.
    assert.ok(!text.replace(/^The replaced versions.*$/m, '').includes(list), 'it is not in the list of restored files');
    assertMine(root);
  }
});

const DESTROY = `for (const path of ${JSON.stringify(DELETED)}) unlinkSync(join(root, path));
      for (const path of ${JSON.stringify(CHANGED)}) writeFileSync(join(root, path), 'from OpenSpec');`;

// Runs `init` in its own process. OpenSpec changes the files with `change`, and then `end` runs.
function runAndStop(t, root, end, change = DESTROY) {
  const url = (path) => JSON.stringify(new URL(path, import.meta.url).href);
  const script = join(folder(t), 'run.mjs');
  writeFileSync(script, `
    import { unlinkSync, writeFileSync } from 'node:fs';
    import { join } from 'node:path';
    import { runInit } from ${url('../packages/spectrail/src/init.mjs')};
    import { fakeExec } from ${url('./helpers/init-project.mjs')};
    const root = ${JSON.stringify(root)};
    const init = async () => {
      ${change}
      ${end}
      await new Promise((done) => { setTimeout(done, 5000); });
    };
    process.exitCode = await runInit(${JSON.stringify(CODEX)}, {
      cwd: root, exec: fakeExec({ init }).exec, ask: {}, log: console.log, nodeVersion: 'v22.20.0', home: '/nowhere', isTTY: false, env: {},
    });`);
  return spawnSync(process.execPath, [script], { encoding: 'utf8' });
}

test('killed halfway: the next run puts the files back, but not over a file that the user changed since', async (t) => {
  const root = folder(t, MINE);
  assert.equal(runAndStop(t, root, "process.kill(process.pid, 'SIGKILL');").signal, 'SIGKILL');
  assert.equal(existsSync(join(root, DELETED[0])), false);
  await wait(1500);
  writeFileSync(join(root, 'CLAUDE.md'), 'my new text');

  const { code, text, calls } = await runWith(t, root, CODEX);
  assert.equal(code, 0, text);
  assert.equal(inits(calls), 1, 'the step runs again');
  assertMine(root, ['CLAUDE.md']);
  assert.equal(read(root, 'CLAUDE.md'), 'my new text');
  const saved = text.match(/node_modules\/\.spectrail\/old-\d+/)?.[0];
  assert.ok(saved && text.includes('CLAUDE.md'), text);
  assert.equal(read(root, `${saved}/CLAUDE.md`), MINE['CLAUDE.md']);
});

test('stopped by a signal: the files are back at once', async (t) => {
  for (const [signal, code] of /** @type {const} */ ([['SIGTERM', 143], ['SIGINT', 130]])) {
    const root = folder(t, MINE);
    const { status, stdout } = runAndStop(t, root, `process.kill(process.pid, '${signal}');`);
    assert.equal(status, code);
    assert.match(stdout, /put them back[^]*The replaced versions.*CLAUDE\.md/);
    assertMine(root);
    assert.equal((await runWith(t, root, CODEX)).code, 0);
    assertMine(root);
  }
});

test('a backup that was not finished is thrown away: OpenSpec had not started', async (t) => {
  const root = folder(t, { ...MINE, [`${STATE}/backup/files/CLAUDE.md`]: 'half' });
  assert.equal((await runWith(t, root, CODEX)).code, 0);
  assertMine(root);
});

test('another run is busy: stop, and leave its backup alone', async (t) => {
  const root = folder(t, MINE);
  const busy = fakeExec({
    init: async (cwd, args) => {
      const other = await runWith(t, cwd, CODEX);
      assert.equal(other.code, 1);
      assert.match(other.text, /another/i);
      destroy(cwd);
      openspecInit(cwd, args);
    },
  });
  assert.equal((await runWith(t, root, CODEX, { exec: busy })).code, 0);
  assertMine(root);
});

test('a place that is taken: the file is named, and its copy stays', async (t) => {
  const root = folder(t, MINE);
  const init = (cwd, args) => {
    rmSync(join(cwd, 'CLAUDE.md'));
    mkdirSync(join(cwd, 'CLAUDE.md'));
    openspecInit(cwd, args);
  };
  const { text } = await runWith(t, root, CODEX, { exec: fakeExec({ init }) });
  const saved = text.match(/node_modules\/\.spectrail\/old-\d+/)?.[0];
  assert.equal(read(root, `${saved}/CLAUDE.md`), MINE['CLAUDE.md']);
});

test('worktrees and dependencies in a tool folder are not copied', async (t) => {
  const root = folder(t, { '.claude/worktrees/a/big.txt': 'x', '.claude/node_modules/a/b.js': 'x', '.claude/settings.json': '{}' });
  let copied;
  const init = (cwd, args) => {
    copied = Object.keys(snapshot(join(cwd, STATE, 'backup/files'))).filter((path) => !path.endsWith('/'));
    openspecInit(cwd, args);
  };
  await run(t, root, { exec: fakeExec({ init }) });
  assert.deepEqual(copied, ['.claude/settings.json']);
});

// saved(root) -> what is in the old-<time> folders, by path.
function saved(root) {
  const out = {};
  if (!existsSync(join(root, STATE))) return out;
  for (const name of readdirSync(join(root, STATE)).filter((n) => /^old-\d+$/.test(n))) {
    Object.assign(out, snapshot(join(root, STATE, name)));
  }
  return out;
}

test('an edit of the user while OpenSpec runs is not lost: the replaced version is kept and named', async (t) => {
  const root = folder(t, { ...MINE, '.claude/settings.local.json': '{}', 'openspec/config.yaml': CONFIG });
  const init = (cwd, args) => {
    destroy(cwd);
    write(cwd, { '.claude/settings.local.json': '{ "mine": 1 }', 'openspec/specs/a/spec.md': 'my spec\nnew line' });
    openspecInit(cwd, args);
    writeFileSync(join(cwd, 'openspec/config.yaml'), `# my new comment\n${read(cwd, 'openspec/config.yaml')}`);
  };
  const { code, text } = await runWith(t, root, CODEX, { exec: fakeExec({ init }) });
  assert.equal(code, 0, text);
  assertMine(root);
  const old = saved(root);
  assert.equal(old['.claude/settings.local.json'], '{ "mine": 1 }');
  assert.equal(old['openspec/specs/a/spec.md'], 'my spec\nnew line');
  assert.match(old['openspec/config.yaml'], /my new comment/);
  const line = text.split('\n').filter((l) => /node_modules\/\.spectrail\/old-\d+/.test(l));
  assert.equal(line.length, 1, text);
  for (const path of ['.claude/settings.local.json', 'openspec/specs/a/spec.md', 'openspec/config.yaml']) assert.ok(line[0].includes(path), line[0]);
  assert.doesNotMatch(text, /OpenSpec changed or deleted/);
});

test('the replaced version cannot be kept: the file is not overwritten, and the next run tries again', async (t) => {
  const root = folder(t, MINE);
  const state = join(root, STATE);
  t.after(() => existsSync(state) && chmodSync(state, 0o755));
  const init = (cwd, args) => {
    writeFileSync(join(cwd, 'CLAUDE.md'), 'edited');
    openspecInit(cwd, args);
    chmodSync(state, 0o555);
  };
  const first = await runWith(t, root, CODEX, { exec: fakeExec({ init }) });
  chmodSync(state, 0o755);
  assert.equal(first.code, 1);
  assert.equal(read(root, 'CLAUDE.md'), 'edited');
  assert.match(first.text, /CLAUDE\.md: EACCES/);
  assert.match(first.text, /node_modules\/\.spectrail\/backup\/files/);

  const second = await runWith(t, root, CODEX);
  assert.equal(second.code, 0, second.text);
  assertMine(root);
  assert.equal(saved(root)['CLAUDE.md'], 'edited');
});

test('an I/O error in the restore: exit 1, the backup stays, the other files are back, the next run finishes', async (t) => {
  const root = folder(t, MINE);
  const dir = join(root, '.cursor/commands');
  t.after(() => existsSync(dir) && chmodSync(dir, 0o755));
  const init = (cwd, args) => { destroy(cwd); openspecInit(cwd, args); chmodSync(dir, 0o555); };
  const first = await runWith(t, root, CODEX, { exec: fakeExec({ init }) });
  assert.equal(first.code, 1);
  assertMine(root, ['.cursor/commands/openspec-review.md']);
  assert.match(first.text, /openspec-review\.md: EACCES/);
  assert.doesNotMatch(first.text, /something else is in their place/);
  assert.ok(existsSync(join(root, STATE, 'backup/manifest.json')));

  // Still not possible: the same error, and nothing else runs.
  const again = await runWith(t, root, CODEX);
  assert.deepEqual([again.code, inits(again.calls)], [1, 0]);
  chmodSync(dir, 0o755);
  const last = await runWith(t, root, CODEX);
  assert.deepEqual([last.code, inits(last.calls)], [0, 1], last.text);
  assertMine(root);
  assert.equal(existsSync(join(root, STATE, 'backup')), false);
});

test('a copy that is missing stops only its own file', async (t) => {
  const root = folder(t, MINE);
  const init = (cwd, args) => { destroy(cwd); rmSync(join(cwd, STATE, 'backup/files/CLAUDE.md')); openspecInit(cwd, args); };
  const { code, text } = await runWith(t, root, CODEX, { exec: fakeExec({ init }) });
  assert.equal(code, 1);
  assert.match(text, /CLAUDE\.md: ENOENT/);
  assertMine(root, ['CLAUDE.md']);
});

test('files over 2 GiB can be compared', (t) => {
  const root = folder(t, { a: 'a', b: 'b', c: 'c', d: 'c' });
  const path = (name) => join(root, name);
  for (const name of ['a', 'b']) truncateSync(path(name), 2200 * 1024 ** 2);
  assert.equal(files.sameContent(path('a'), path('b')), false, 'the first byte is different');
  assert.equal(files.sameContent(path('a'), path('c')), false);
  assert.equal(files.sameContent(path('c'), path('d')), true);
  writeFileSync(path('c'), 'x'.repeat(3_000_000));
  writeFileSync(path('d'), `${'x'.repeat(2_999_999)}y`);
  assert.equal(files.sameContent(path('c'), path('d')), false);
});

test('a failed step: a config that is empty, broken or lost values goes back', async (t) => {
  const mine = 'schema: spec-driven   # keep\nrules:\n  specs:\n    - One\n    - Two\n';
  for (const bad of ['', 'schema: [\n', 'schema: spec-driven\n', 'schema: spec-driven\nrules:\n  specs:\n    - One\n', 'schema: other\nrules:\n  specs: [One, Two]\n']) {
    const root = folder(t, { 'openspec/config.yaml': mine });
    const init = (cwd) => { writeFileSync(join(cwd, 'openspec/config.yaml'), bad); return { code: 1, stdout: '', stderr: 'boom' }; };
    assert.equal((await runWith(t, root, CODEX, { exec: fakeExec({ init }) })).code, 1);
    assert.equal(read(root, 'openspec/config.yaml'), mine, JSON.stringify(bad));
  }
});

test('the timer does not stop the run when the backup is gone', async (t) => {
  const root = folder(t, { ...openspecCopy('2.4.2') });
  const init = async (cwd, args) => {
    rmSync(join(cwd, STATE, 'backup/alive'));
    openspecInit(cwd, args);
    await wait(400);
  };
  assert.equal((await runWith(t, root, CODEX, { exec: fakeExec({ init }) })).code, 0);
});

test('"Stopped" after a recovery says what was put back', async (t) => {
  const root = folder(t, MINE);
  runAndStop(t, root, "process.kill(process.pid, 'SIGKILL');");
  const { code, text } = await runWith(t, root, [], { answers: { modules: null } });
  assert.equal(code, 1);
  assert.doesNotMatch(text, /Nothing was changed/);
  assert.match(text.slice(text.indexOf('Stopped')), /put back.*CLAUDE\.md/s);
});

test('"Stopped" after a recovery that rewrote only the OpenSpec config names it', async (t) => {
  const root = folder(t, { 'openspec/config.yaml': CONFIG });
  const rewrite = "writeFileSync(join(root, 'openspec/config.yaml'), 'schema: spec-driven # keep\\nskillsScope: project\\n');";
  runAndStop(t, root, "process.kill(process.pid, 'SIGKILL');", rewrite);
  const { code, text } = await runWith(t, root, [], { answers: { modules: null } });
  assert.equal(code, 1);
  assert.equal(read(root, 'openspec/config.yaml'), `${CONFIG}skillsScope: project\n`);
  assert.doesNotMatch(text, /Nothing was changed/);
  assert.match(text.slice(text.indexOf('Stopped')), /put back.*openspec\/config\.yaml/);
});

test('a config that was cut inside a UTF-8 character is damaged: the old one goes back', async (t) => {
  const mine = 'schema: spec-driven\ncontext: caf\u00e9\n';
  const cut = Buffer.from(mine).subarray(0, -2);
  for (const done of [false, true]) {
    const root = folder(t, { 'openspec/config.yaml': mine });
    const init = (cwd, args) => {
      openspecInit(cwd, args);
      writeFileSync(join(cwd, 'openspec/config.yaml'), cut);
      return done ? undefined : { code: 1, stdout: '', stderr: 'boom' };
    };
    const { text } = await runWith(t, root, CODEX, { exec: fakeExec({ init }) });
    assert.ok(read(root, 'openspec/config.yaml').startsWith(mine), text);
    assert.doesNotMatch(text, /could not put/);
    assert.equal(existsSync(join(root, STATE, 'backup')), false);
    assert.equal((await runWith(t, root, CODEX)).code, 0);
  }
});

test('OpenSpec changes skillsScope from global to project: no value is lost, and the text stays', async (t) => {
  const mine = 'schema: spec-driven   # keep\nskillsScope: global # mine\n';
  for (const done of [false, true]) {
    const root = folder(t, { 'openspec/config.yaml': mine });
    const init = (cwd, args) => {
      openspecInit(cwd, args.filter((a) => a !== '--scope'));
      writeFileSync(join(cwd, 'openspec/config.yaml'), 'schema: spec-driven # keep\nskillsScope: project # mine\n');
      return done ? undefined : { code: 1, stdout: '', stderr: 'boom' };
    };
    await runWith(t, root, CODEX, { exec: fakeExec({ init }) });
    const after = read(root, 'openspec/config.yaml');
    assert.ok(after.startsWith(mine.replace('global', 'project')), after);
  }
});

test('the OpenSpec config is in the list of restored files: the text does not say to delete it', async (t) => {
  for (const others of [{}, { 'openspec/AGENTS.md': 'mine' }]) {
    const root = folder(t, { 'openspec/config.yaml': CONFIG, ...others });
    const init = (cwd, args) => {
      openspecInit(cwd, args);
      writeFileSync(join(cwd, 'openspec/config.yaml'), '');
      for (const path of Object.keys(others)) unlinkSync(join(cwd, path));
    };
    const { code, text } = await runWith(t, root, CODEX, { exec: fakeExec({ init }) });
    assert.equal(code, 0, text);
    const part = text.slice(text.indexOf('put them back'), text.indexOf('The replaced versions'));
    assert.match(part, /openspec\/config\.yaml/);
    assert.doesNotMatch(part, /you can delete them\./);
    assert.equal(/delete the other files/.test(part), Object.keys(others).length > 0, part);
  }
});

test('a backup whose manifest cannot be read is not thrown away', async (t) => {
  const root = folder(t, { [`${STATE}/backup/manifest.json`]: '{ half', [`${STATE}/backup/files/a`]: 'x' });
  const { code, text } = await runWith(t, root, CODEX);
  assert.equal(code, 1);
  assert.match(text, /backup/);
  assert.equal(read(root, `${STATE}/backup/files/a`), 'x');
});

// Runs `init` in its own process, which ends with SIGKILL just before call number
// `stop` of a function that changes files. `partial` lets `rm` of the backup delete
// all but one file first. Resolves to true when it was killed.
function killAt(root, script, { stop = 0, partial = '' }) {
  const child = spawn(process.execPath, [script, root, String(stop), partial], { stdio: 'ignore' });
  return new Promise((done) => { child.on('exit', (_code, signal) => done(signal === 'SIGKILL')); });
}
function killScript(t) {
  const url = (path) => JSON.stringify(new URL(path, import.meta.url).href);
  const script = join(folder(t), 'kill.mjs');
  writeFileSync(script, `
    import fs from 'node:fs';
    import { syncBuiltinESMExports } from 'node:module';
    import { join } from 'node:path';
    const [, , root, stop, partial] = process.argv;
    const real = { ...fs };
    const die = () => process.kill(process.pid, 'SIGKILL');
    let calls = 0;
    let on = true;
    for (const name of ['copyFileSync', 'renameSync', 'mkdirSync', 'rmSync', 'rmdirSync', 'writeFileSync', 'unlinkSync', 'symlinkSync', 'linkSync', 'chmodSync']) {
      fs[name] = (...args) => {
        if (on) calls += 1;
        if (on && calls === Number(stop)) die();
        if (partial && partial !== 'init' && name === 'rmSync' && /backup$/.test(args[0]) && fs.existsSync(join(args[0], 'files'))) {
          real.rmSync(join(args[0], partial), { recursive: true, force: true });
          die();
        }
        return real[name](...args);
      };
    }
    syncBuiltinESMExports();
    const { runInit } = await import(${url('../packages/spectrail/src/init.mjs')});
    const { fakeExec, openspecInit } = await import(${url('./helpers/init-project.mjs')});
    const init = (cwd, args) => {
      on = false;
      real.unlinkSync(join(root, '.cursor/commands/openspec-review.md'));
      real.writeFileSync(join(root, 'CLAUDE.md'), 'EDIT');
      openspecInit(cwd, args);
      if (partial === 'init') die();
      on = true;
    };
    process.exitCode = await runInit(${JSON.stringify(CODEX)}, {
      cwd: root, exec: fakeExec({ init }).exec, ask: {}, log: () => {}, nodeVersion: 'v22.20.0', home: '/nowhere', isTTY: false, env: {},
    });`);
  return script;
}
const SMALL = {
  ...openspecCopy('2.4.2'),
  'package.json': JSON.stringify({ devDependencies: { spectrail: '1', '@fission-ai/openspec': '2' } }),
  '.cursor/commands/openspec-review.md': 'my review',
  'CLAUDE.md': 'my text',
  'openspec/config.yaml': CONFIG,
};

async function assertRecovered(t, root, at) {
  // OpenSpec ran, so the user made the edit: it must be somewhere from then on.
  const edited = existsSync(join(root, '.agents/skills/openspec-propose/SKILL.md'));
  const restoring = existsSync(join(root, STATE, 'backup/manifest.json'));
  const { code, text } = await runWith(t, root, CODEX);
  assert.equal(code, 0, `${at}: ${text}`);
  assert.equal(read(root, '.cursor/commands/openspec-review.md'), 'my review', at);
  assert.equal(read(root, 'CLAUDE.md'), 'my text', at);
  assert.ok(read(root, 'openspec/config.yaml').startsWith(CONFIG), at);
  if (edited) assert.ok(Object.values(saved(root)).includes('EDIT'), `${at}: the edit is lost`);
  assert.equal(existsSync(join(root, STATE, 'backup')), false, at);
  const temp = Object.keys(snapshot(root)).filter((path) => /(CLAUDE|openspec-review|config\.yaml).*\.tmp$/.test(path));
  // After the backup is closed, a stop in another write can leave its own hidden file.
  if (restoring) assert.deepEqual(temp, [], at);
}

test('SIGKILL before any single change of a file: the next run has every file, and the edit', async (t) => {
  const script = killScript(t);
  let killed = 0;
  let ended = false;
  let stop = 1;
  const worker = async () => {
    while (!ended) {
      const at = stop;
      stop += 1;
      const root = folder(t, SMALL);
      if (await killAt(root, script, { stop: at })) {
        killed += 1;
        await assertRecovered(t, root, `call ${at}`);
      } else ended = true;
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  assert.ok(killed > 25, `only ${killed} places`);
});

test('SIGKILL again while the next run puts the files back: the run after it still has everything', async (t) => {
  const script = killScript(t);
  await Promise.all(Array.from({ length: 20 }, async (_, i) => {
    const root = folder(t, SMALL);
    assert.equal(await killAt(root, script, { partial: 'init' }), true);
    assert.equal(await killAt(root, script, { stop: i + 1 }), true);
    await assertRecovered(t, root, `call ${i + 1} of the second run`);
  }));
});

test('SIGKILL while the backup is deleted: what is left of it is cleaned up', async (t) => {
  const script = killScript(t);
  for (const partial of ['files', 'alive']) {
    const root = folder(t, SMALL);
    assert.equal(await killAt(root, script, { partial }), true);
    await assertRecovered(t, root, partial);
  }
});
