// Looks at a project before `spectrail init` changes it. It only reads.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { MODULES } from './modules.mjs';
import { modulesOn } from './source.mjs';
import { commandFolders, toolFolder } from './tools.mjs';
import { installation } from './workspace.mjs';

// The AI tools that detection knows. The names are OpenSpec tool ids, and each
// tool has the folder `.<id>`.
const TOOLS = ['claude', 'cursor', 'codex', 'gemini'];
const CONFIG_NAMES = ['spectrail.config.mjs', 'spectrail.config.js'];
// Folders with a name that starts with `.` are skipped too: git, worktrees and caches.
const SKIP_DIRS = new Set(['node_modules', 'build', 'dist', '_build', 'deps', 'Pods']);
// Errors that mean: there is no folder here that we can read.
const NO_FOLDER = new Set(['ENOENT', 'ENOTDIR', 'ELOOP', 'EACCES', 'EPERM']);

/**
 * @typedef {object} Found
 * @property {string} root the full path of the project
 * @property {Record<string, any>|null} packageJson
 * @property {import('./workspace.mjs').PackageManager} packageManager
 * @property {boolean} pnpmWorkspace
 * @property {1|2|null} yarn the major version of Yarn; 2 for each later one
 * @property {boolean} pnp Yarn does not make node_modules
 * @property {string|null} workspaceRoot a parent folder, when this project is one of its packages
 * @property {{ dir: boolean, version: string|null, installed: boolean, legacyCommands: boolean }} openspec
 *   `dir`: openspec/ exists. `version`: the version in use. `installed`: the project has a copy.
 * @property {{ dir: string|null, files: string[], otherDirs: string[] }} pen
 *   paths from the root with `/`; the root is `.`
 * @property {string[]} tools OpenSpec ids of the AI tools with a folder in the project
 * @property {(tool: string) => boolean} toolSetup true when the OpenSpec skills or commands of the tool exist
 * @property {{ file: string|null, modules: string[] }} config
 * @property {string[]} configsBelow the Spectrail configs in subfolders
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

// The version of the copy that Node would load from the project: it can be in a
// parent folder. `require.resolve` also looks in global folders, so this does not use it.
/** projectCopy(root) -> the installed OpenSpec and its folder, or null.
 * @param {string} root @returns {{ version: string, dir: string } | null} */
export function projectCopy(root) {
  const dir = join(root, 'node_modules/@fission-ai/openspec');
  const json = readJsonObject(join(dir, 'package.json'));
  if (json) return { version: json.version, dir };
  const parent = dirname(root);
  return parent === root ? null : projectCopy(parent);
}

async function findOpenspec(root, exec) {
  const copy = projectCopy(root);
  const installed = copy !== null;
  let version = copy?.version ?? null;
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

// The paths of all files that `wanted(name)` takes. Links are not followed: an entry
// that is a link is not a folder and not a file.
function findFiles(root, wanted, dir = '') {
  return entries(join(root, dir)).flatMap((entry) => {
    const path = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return entry.name.startsWith('.') || SKIP_DIRS.has(entry.name) ? [] : findFiles(root, wanted, path);
    return entry.isFile() && wanted(entry.name) ? [path] : [];
  });
}

// The folder with the most .pen files wins. Libraries count only in a tie, and
// then the first folder in the alphabet wins.
function findPen(files) {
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
const skillDirs = (tool) => [`${toolFolder(tool)}/skills`, ...(tool === 'claude' ? [] : ['.agents/skills'])];

// OpenSpec names its skills `openspec` and `openspec-*`.
function hasOpenspecSkills(dir) {
  return entries(dir).some(({ name }) => /^openspec(-|$)/.test(name) && existsSync(join(dir, name, 'SKILL.md')));
}

// Below 1.0 the commands had `openspec` in the name: those are not a setup. The
// `idea.md` command is ours. OpenSpec can be set to write commands and no skills.
function hasOpenspecCommands(root, tool) {
  return commandFolders(tool).flatMap((dir) => ['commands', 'command', 'prompts', 'workflows', 'openspec/commands']
    .map((sub) => join(root, dir, sub))).some((dir) => (
    entries(dir).some(({ name }) => /^opsx-.*(\.md|\.prompt)$/.test(name))
      || entries(join(dir, 'opsx')).some(({ name }) => /\.(md|toml)$/.test(name) && name !== 'idea.md')));
}

function skillCheck(root, home, env) {
  return (tool) => {
    if (hasOpenspecCommands(root, tool)) return true;
    const dirs = [root, home].flatMap((base) => skillDirs(tool).map((dir) => join(base, dir)));
    // Claude Code can have its home folder in another place.
    if (tool === 'claude' && env.CLAUDE_CONFIG_DIR) dirs.push(join(env.CLAUDE_CONFIG_DIR, 'skills'));
    return dirs.some(hasOpenspecSkills);
  };
}

// The config is read as text: to import it would run code of the project.
function findConfig(root) {
  const file = CONFIG_NAMES.map((name) => join(root, name)).find((f) => existsSync(f));
  if (!file) return { file: null, modules: [] };
  return { file, modules: modulesOn(readFileSync(file, 'utf8'), MODULES.map((m) => m.name)).on };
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
  const files = findFiles(dir, (name) => name.endsWith('.pen') || CONFIG_NAMES.includes(name)).sort();
  return {
    root: dir,
    packageJson,
    ...installation(dir, packageJson),
    openspec: await findOpenspec(dir, exec),
    pen: findPen(files.filter((file) => file.endsWith('.pen'))),
    tools: TOOLS.filter((tool) => isDir(join(dir, `.${tool}`))),
    toolSetup: skillCheck(dir, home, env),
    config: findConfig(dir),
    configsBelow: files.filter((file) => file.includes('/') && !file.endsWith('.pen')),
  };
}
