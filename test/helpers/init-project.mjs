// A project in a temporary folder, for the tests of `spectrail init` and `spectrail add`.
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { detect } from '../../packages/spectrail/src/detect.mjs';
import { runInit } from '../../packages/spectrail/src/init.mjs';

/** write(root, files): a name that ends with `/` is an empty folder.
 * @param {string} root @param {Record<string, string>} files */
export function write(root, files) {
  for (const [name, content] of Object.entries(files)) {
    const file = join(root, name);
    mkdirSync(name.endsWith('/') ? file : dirname(file), { recursive: true });
    if (!name.endsWith('/')) writeFileSync(file, content);
  }
}

/** A temporary folder with the given files, deleted after the test.
 * @param {any} t @param {Record<string, string>} [files] */
export function folder(t, files = {}) {
  const root = mkdtempSync(join(tmpdir(), 'spectrail-init-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  write(root, files);
  return root;
}

/** snapshot(root) -> each path with its content, byte for byte. A link has its target. */
export function snapshot(root, dir = '') {
  const out = {};
  for (const name of readdirSync(join(root, dir)).sort()) {
    const path = dir ? `${dir}/${name}` : name;
    const stat = lstatSync(join(root, path));
    if (stat.isSymbolicLink()) out[path] = `-> ${readlinkSync(join(root, path))}`;
    else if (stat.isDirectory()) Object.assign(out, { [`${path}/`]: '' }, snapshot(root, path));
    else out[path] = readFileSync(join(root, path)).toString('latin1');
  }
  return out;
}

const NO_COMMAND = { code: 127, stdout: '', stderr: 'not found' };

/** detect() with nothing on the PATH and an empty home folder. */
export const look = (t, root) => detect(root, { exec: async () => NO_COMMAND, env: {}, home: folder(t) });

const OPENSPEC = 'node_modules/@fission-ai/openspec';

/** The files of an installed OpenSpec. @param {string} version */
export const openspecCopy = (version) => ({
  [`${OPENSPEC}/package.json`]: JSON.stringify({ name: '@fission-ai/openspec', version, bin: { openspec: './bin/openspec.js' } }),
  [`${OPENSPEC}/bin/openspec.js`]: '',
});

// What `npm install` does here: a new entry in package.json, and a copy of OpenSpec.
function install(cwd, packages) {
  const file = join(cwd, 'package.json');
  const json = JSON.parse(readFileSync(file, 'utf8'));
  for (const spec of packages) {
    const at = spec.lastIndexOf('@');
    const [name, range] = at > 0 ? [spec.slice(0, at), spec.slice(at + 1)] : [spec, '^1.0.0'];
    json.devDependencies = { ...json.devDependencies, [name]: range };
    if (name === '@fission-ai/openspec') write(cwd, openspecCopy(range.replace('^', '')));
  }
  writeFileSync(file, JSON.stringify(json, null, 2));
}

// What `openspec init` does here. OpenSpec 2 also writes its scope to the config,
// and formats the file again.
export function openspecInit(cwd, args) {
  const tool = args[args.indexOf('--tools') + 1];
  const config = join(cwd, 'openspec/config.yaml');
  const skill = 'openspec-propose/SKILL.md';
  write(cwd, { 'openspec/specs/': '', [`.agents/skills/${skill}`]: 'x', ...(tool === 'claude' && { [`.claude/skills/${skill}`]: 'x' }) });
  if (!existsSync(config)) writeFileSync(config, 'schema: spec-driven\n');
  if (args.includes('--scope')) {
    writeFileSync(config, `${readFileSync(config, 'utf8').replace(/ +#/g, ' #')}skillsScope: project\n`);
  }
}

/** A fake `exec` that records the calls. `init` takes the place of `openspec init`,
 * and can give the result of a command that failed.
 * @param {{ fail?: (command: string, args: string[]) => boolean, output?: string,
 *   init?: (cwd: string, args: string[]) => any }} [options] `output`: what a failed command prints */
export function fakeExec({ fail = () => false, output = 'some output', init = openspecInit } = {}) {
  /** @type {{ command: string, args: string[], options: any }[]} */
  const calls = [];
  const exec = async (command, args, options) => {
    if (command === 'openspec') return NO_COMMAND;
    calls.push({ command, args, options });
    if (fail(command, args)) return { code: 1, stdout: output, stderr: 'npm error E404' };
    if (args.includes('init')) {
      const result = await init(options.cwd, args);
      if (result) return result;
    } else install(options.cwd, args.filter((a) => a.includes('spectrail') || a.includes('/')));
    return { code: 0, stdout: '', stderr: '' };
  };
  return { exec, calls };
}

/** runWith(t, root, args, options) runs `runInit`, or another `command` -> { code, text, calls, asked }.
 * `answers` are what the user types.
 * @param {any} t @param {string} root @param {string[]} args @param {any} [options] */
export async function runWith(t, root, args, { command = runInit, answers = {}, exec = fakeExec(), ...system } = {}) {
  const out = [];
  const asked = [];
  const question = (name) => async () => {
    asked.push(name);
    if (!Object.hasOwn(answers, name)) throw new Error(`no answer for ${name}`);
    return answers[name];
  };
  const ask = { modules: question('modules'), tool: question('tool'), confirm: question('confirm') };
  const code = await command(args, {
    cwd: root, exec: exec.exec, ask, log: (text) => out.push(text), nodeVersion: 'v22.20.0', home: folder(t), isTTY: true, env: {}, ...system,
  });
  return { code, text: out.join('\n'), calls: exec.calls, asked };
}
