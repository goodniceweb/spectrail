// Looks at a project before `spectrail init` changes it. It only reads.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { MODULES } from './modules.mjs';

// The AI tools that detection knows. The names are OpenSpec tool ids, and each
// tool has the folder `.<id>`.
const TOOLS = ['claude', 'cursor', 'codex', 'gemini'];
const LOCK_FILES = {
  'pnpm-lock.yaml': 'pnpm',
  'yarn.lock': 'yarn',
  'bun.lock': 'bun',
  'bun.lockb': 'bun',
  'package-lock.json': 'npm',
  'npm-shrinkwrap.json': 'npm',
};
const CONFIG_NAMES = ['spectrail.config.mjs', 'spectrail.config.js'];
// Folders with a name that starts with `.` are skipped too: git, worktrees and caches.
const SKIP_DIRS = new Set(['node_modules', 'build', 'dist', '_build', 'deps', 'Pods']);
// Errors that mean: there is no folder here that we can read.
const NO_FOLDER = new Set(['ENOENT', 'ENOTDIR', 'ELOOP', 'EACCES', 'EPERM']);

/** @typedef {'npm'|'pnpm'|'yarn'|'bun'} PackageManager */

/**
 * @typedef {object} Found
 * @property {string} root the full path of the project
 * @property {Record<string, any>|null} packageJson
 * @property {PackageManager} packageManager
 * @property {boolean} pnpmWorkspace
 * @property {{ dir: boolean, version: string|null, installed: boolean, legacyCommands: boolean }} openspec
 *   `dir`: openspec/ exists. `version`: the version in use. `installed`: the project has a copy.
 * @property {{ dir: string|null, files: string[], otherDirs: string[] }} pen
 *   paths from the root with `/`; the root is `.`
 * @property {string[]} tools OpenSpec ids of the AI tools with a folder in the project
 * @property {(tool: string) => boolean} toolSetup true when the OpenSpec skills of the tool exist
 * @property {{ file: string|null, modules: string[] }} config
 */

function isDir(path) {
  try {
    return statSync(path).isDirectory();
  } catch (err) {
    if (NO_FOLDER.has(err.code)) return false;
    throw err;
  }
}

// readJsonObject(file) -> the object in the file, or null when there is no file.
// A file that exists but cannot be read is not a missing file: a later step
// would write over it.
function readJsonObject(file) {
  if (!existsSync(file)) return null;
  try {
    const json = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    if (!json || typeof json !== 'object' || Array.isArray(json)) throw new Error('It is not a JSON object.');
    return json;
  } catch (err) {
    throw new Error(`Cannot read ${file}: ${err.message}`, { cause: err });
  }
}

/** @returns {PackageManager} */
function packageManager(root, packageJson) {
  const field = String(packageJson?.packageManager ?? '').split('@')[0];
  if (Object.values(LOCK_FILES).includes(field)) return /** @type {PackageManager} */ (field);
  const lock = Object.keys(LOCK_FILES).find((name) => existsSync(join(root, name)));
  return /** @type {PackageManager} */ (LOCK_FILES[lock] ?? 'npm');
}

// The version of the copy that Node would load from the project: it can be in a
// parent folder. `require.resolve` also looks in global folders, so this does not use it.
function projectCopy(root) {
  const json = readJsonObject(join(root, 'node_modules/@fission-ai/openspec/package.json'));
  if (json) return json.version;
  const parent = dirname(root);
  return parent === root ? null : projectCopy(parent);
}

async function findOpenspec(root, exec) {
  let version = projectCopy(root);
  const installed = version !== null;
  if (!installed) {
    const result = await exec('openspec', ['--version'], { cwd: root });
    version = (result.code === 0 && result.stdout.match(/\d+\.\d+\.\d+(-[\w.]+)?/)?.[0]) || null;
  }
  return {
    dir: isDir(join(root, 'openspec')),
    version,
    installed,
    legacyCommands: existsSync(join(root, '.claude/commands/opsx')),
  };
}

function entries(dir) {
  try {
    return readdirSync(dir, { withFileTypes: true });
  } catch (err) {
    if (NO_FOLDER.has(err.code)) return [];
    throw err;
  }
}

// The paths of all .pen files. Links are not followed: an entry that is a link
// is not a folder and not a file.
function penFiles(root, dir = '') {
  return entries(join(root, dir)).flatMap((entry) => {
    const path = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return entry.name.startsWith('.') || SKIP_DIRS.has(entry.name) ? [] : penFiles(root, path);
    return entry.isFile() && entry.name.endsWith('.pen') ? [path] : [];
  });
}

// The folder with the most .pen files wins. Libraries count only in a tie, and
// then the first folder in the alphabet wins.
function findPen(root) {
  const files = penFiles(root).sort();
  const counts = new Map();
  for (const file of files) {
    const dir = dirname(file);
    const count = counts.get(dir) ?? { screens: 0, libs: 0 };
    count[file.endsWith('.lib.pen') ? 'libs' : 'screens'] += 1;
    counts.set(dir, count);
  }
  const [dir = null, ...otherDirs] = [...counts.keys()].sort().sort((a, b) => (
    counts.get(b).screens - counts.get(a).screens || counts.get(b).libs - counts.get(a).libs
  ));
  return { dir, files, otherDirs: otherDirs.sort() };
}

// The folders where a tool reads skills, the same in the project and in home.
// OpenSpec 1 writes to the folder of the tool. OpenSpec 2 writes to
// `.agents/skills/`; Claude Code does not read it, so it gets links in `.claude/`.
const skillDirs = (tool) => [`.${tool}/skills`, ...(tool === 'claude' ? [] : ['.agents/skills'])];

// OpenSpec names its skills `openspec` and `openspec-*`.
function hasOpenspecSkills(dir) {
  return entries(dir).some(({ name }) => /^openspec(-|$)/.test(name) && existsSync(join(dir, name, 'SKILL.md')));
}

function skillCheck(root, home, env) {
  return (tool) => {
    const dirs = [root, home].flatMap((base) => skillDirs(tool).map((dir) => join(base, dir)));
    // Claude Code can have its home folder in another place.
    if (tool === 'claude' && env.CLAUDE_CONFIG_DIR) dirs.push(join(env.CLAUDE_CONFIG_DIR, 'skills'));
    return dirs.some(hasOpenspecSkills);
  };
}

// The text between the parentheses of each `preset(` call.
function presetArgs(code) {
  return [...code.matchAll(/(?<![\w$])preset\s*\(/g)].map((call) => {
    const from = call.index + call[0].length;
    let depth = 1;
    let to = from;
    for (; to < code.length && depth > 0; to += 1) {
      if (code[to] === '(') depth += 1;
      if (code[to] === ')') depth -= 1;
    }
    return code.slice(from, to);
  });
}

// The config is read as text: to import it would run code of the project.
function findConfig(root) {
  const file = CONFIG_NAMES.map((name) => join(root, name)).find((f) => existsSync(f));
  if (!file) return { file: null, modules: [] };
  const names = MODULES.map((m) => m.name);
  // Comments and strings out, so that `// pen()` does not count. A string that
  // is only a module name stays: it can be a key, as in `'kanban': false`.
  const code = readFileSync(file, 'utf8').replace(
    /\/\/[^\n]*|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g,
    (text) => (names.includes(text.slice(1, -1)) ? text.slice(1, -1) : ' '),
  );
  const presets = presetArgs(code);
  const called = (name) => new RegExp(`(?<![\\w$])${name}\\s*\\(`).test(code);
  const inPreset = (name) => presets.some((args) => !new RegExp(`(?<![\\w$])${name}\\s*:\\s*false\\b`).test(args));
  return { file, modules: names.filter((name) => inPreset(name) || called(name)) };
}

/**
 * detect(root, { exec, env, home }) -> what the project has. It writes nothing.
 * It throws when package.json is there but is not a JSON object.
 * @param {string} root
 * @param {{ exec: import('./exec.mjs').Exec, env: Record<string, string|undefined>, home: string }} system
 * @returns {Promise<Found>}
 */
export async function detect(root, { exec, env, home }) {
  const dir = resolve(root);
  const packageJson = readJsonObject(join(dir, 'package.json'));
  return {
    root: dir,
    packageJson,
    packageManager: packageManager(dir, packageJson),
    pnpmWorkspace: existsSync(join(dir, 'pnpm-workspace.yaml')),
    openspec: await findOpenspec(dir, exec),
    pen: findPen(dir),
    tools: TOOLS.filter((tool) => isDir(join(dir, `.${tool}`))),
    toolSetup: skillCheck(dir, home, env),
    config: findConfig(dir),
  };
}
