// How a project installs its packages: the package manager, and where. It only reads.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parse } from 'yaml';

const LOCK_FILES = {
  'pnpm-lock.yaml': 'pnpm',
  'yarn.lock': 'yarn',
  'bun.lock': 'bun',
  'bun.lockb': 'bun',
  'package-lock.json': 'npm',
  'npm-shrinkwrap.json': 'npm',
};

/** @typedef {'npm'|'pnpm'|'yarn'|'bun'} PackageManager */

const lockFile = (dir) => Object.keys(LOCK_FILES).find((name) => existsSync(join(dir, name)));

/** @returns {PackageManager} */
function packageManager(root, packageJson) {
  const field = String(packageJson?.packageManager ?? '').split('@')[0];
  if (Object.values(LOCK_FILES).includes(field)) return /** @type {PackageManager} */ (field);
  return /** @type {PackageManager} */ (LOCK_FILES[lockFile(root)] ?? 'npm');
}

// read(file, parser) -> the content, or null when it is missing or not valid. These
// files give hints only, and some are not in the project.
function read(file, parser) {
  try {
    return parser(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

// yarnVersion(root, packageJson) -> 1, or 2 for each later version; null when it is not known.
/** @returns {1|2|null} */
function yarnVersion(root, packageJson) {
  const field = String(packageJson?.packageManager ?? '').match(/^yarn@(\d+)/);
  if (field) return Number(field[1]) === 1 ? 1 : 2;
  const lock = read(join(root, 'yarn.lock'), String) ?? '';
  if (/^# yarn lockfile v1$/m.test(lock.replaceAll('\r', ''))) return 1;
  return /^__metadata:/m.test(lock) ? 2 : null;
}

function parents(dir) {
  const parent = dirname(dir);
  return parent === dir ? [] : [parent, ...parents(parent)];
}

/** isWorkspace(dir) -> true for the root of a workspace. @param {string} dir */
const isWorkspace = (dir) => (
  existsSync(join(dir, 'pnpm-workspace.yaml')) || Boolean(read(join(dir, 'package.json'), JSON.parse)?.workspaces));

// Yarn reads .yarnrc.yml in the parent folders too, and the nearest value counts.
const nodeLinker = (root) => [root, ...parents(root)]
  .map((dir) => read(join(dir, '.yarnrc.yml'), parse)?.nodeLinker).find((value) => value !== undefined);

/**
 * installation(root, packageJson) -> how to install here.
 * @param {string} root
 * @param {Record<string, any> | null} packageJson
 * @returns {{ packageManager: PackageManager, pnpmWorkspace: boolean, yarn: 1|2|null, pnp: boolean, workspaceRoot: string|null }}
 *   `pnp`: Yarn does not make node_modules. `workspaceRoot`: a parent folder, when this is one of its packages.
 */
export function installation(root, packageJson) {
  const manager = packageManager(root, packageJson);
  const yarn = manager === 'yarn' ? yarnVersion(root, packageJson) : null;
  const own = lockFile(root) || isWorkspace(root);
  return {
    packageManager: manager,
    pnpmWorkspace: existsSync(join(root, 'pnpm-workspace.yaml')),
    yarn,
    pnp: existsSync(join(root, '.pnp.cjs')) || (yarn === 2 && nodeLinker(root) !== 'node-modules'),
    workspaceRoot: own ? null : parents(root).find(isWorkspace) ?? null,
  };
}
