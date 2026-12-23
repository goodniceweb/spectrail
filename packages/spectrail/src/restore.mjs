// Puts the files of a backup back in their place, one by one. An error at one file
// never stops the others. No version is lost: what a file has now goes to the
// `old-<time>` folder before the old text takes its place, because nobody knows who
// wrote it, OpenSpec or the user.
import {
  chmodSync, constants, copyFileSync, existsSync, mkdirSync, readFileSync, readlinkSync, renameSync, rmSync, statSync,
  symlinkSync, writeFileSync,
} from 'node:fs';
import { isUtf8 } from 'node:buffer';
import { basename, dirname, join } from 'node:path';
import { entry, leaves, readText, sameContent } from './files.mjs';
import { keepsValues, undoFormat } from './openspec-config.mjs';

export const STATE = 'node_modules/.spectrail';
export const FILES = `${STATE}/backup/files`;
const TOOL_LIST = '.agents/skills/.openspec-target';

/**
 * @typedef {import('./guarded-files.mjs').Item} Item
 *
 * @typedef {object} Manifest
 * @property {string} config the path of the OpenSpec config
 * @property {number} pid the process that made the backup
 * @property {string} old the name of the folder for versions that are replaced
 * @property {Item[]} items
 *
 * @typedef {object} Restored
 * @property {string[]} back the files that are as they were again
 * @property {string[]} replaced the paths in `old` with what stood in their place
 * @property {string[]} left the files that stay as they are now; `old` has the version of the backup
 * @property {{ path: string, reason: string }[]} failed the files that an error stopped: try again
 * @property {string} old the folder, from the project root
 */

/**
 * The files that OpenSpec may change. Every other file goes back as it was.
 * `keep` gives the text that the file should have, or null for the old file.
 * @type {{ is: (path: string, manifest: Manifest) => boolean, keep: (root: string, path: string, done: boolean) => string | null }[]}
 */
const EXCEPTIONS = [
  // The OpenSpec config: OpenSpec 2 saves `skillsScope` in it, and asks again without it.
  // The text of the user stays, with this one new value.
  {
    is: (path, { config }) => path === config,
    keep(root, path, done) {
      const before = readFileSync(join(root, FILES, path), 'utf8');
      // A write that stopped inside a character leaves a damaged file.
      const bytes = readFileSync(join(root, path));
      if (!isUtf8(bytes)) return null;
      const after = bytes.toString('utf8');
      return keepsValues(before, after, done) ? undoFormat(before, after) : null;
    },
  },
  // The list of tools of OpenSpec 2. It is a record of OpenSpec, not a text of the user,
  // and with the old list `openspec update` skips the new tool. After a failure the new
  // list is not true, so the old one goes back.
  { is: (path) => path === TOOL_LIST, keep: (root, path, done) => (done ? readText(root, path) : null) },
];

/** tempPath(manifest, path) -> the name of our half-written file. A later run knows it too.
 * @param {Manifest} manifest @param {string} path */
const tempPath = ({ pid }, path) => join(dirname(path), `.${basename(path)}.${pid}.tmp`);

// freePath(root, path) -> a full path that is not taken: an earlier try can have used it.
function freePath(root, path) {
  const file = join(root, path);
  let free = file;
  for (let n = 2; entry(free); n += 1) free = `${file}.${n}`;
  mkdirSync(dirname(free), { recursive: true });
  return free;
}

/** isSame(root, item) -> true when the file is as it was. @param {string} root @param {Item} item */
function isSame(root, { path, mode, link }) {
  const file = join(root, path);
  const now = entry(file);
  if (link !== undefined) return Boolean(now?.isSymbolicLink()) && readlinkSync(file) === link;
  const copy = join(root, FILES, path);
  // Without its copy, the file cannot be compared: that is an error.
  statSync(copy);
  return Boolean(now?.isFile()) && (now.mode & 0o7777) === mode && sameContent(file, copy);
}

// isTaken(root, path) -> true when something of another kind is in the place of the file.
function isTaken(root, path) {
  if (entry(join(root, path))?.isDirectory() || leaves(root, dirname(path))) return true;
  let dir = join(root, dirname(path));
  while (!existsSync(dir)) dir = dirname(dir);
  return !statSync(dir).isDirectory();
}

/** makeCopy(root, item, target) writes the version of the backup. @param {string} root @param {Item} item @param {string} target */
function makeCopy(root, { path, mode, link }, target) {
  if (link !== undefined) symlinkSync(link, target);
  else {
    copyFileSync(join(root, FILES, path), target, constants.COPYFILE_FICLONE);
    chmodSync(target, mode);
  }
}

// moveAside(file, kept) moves the version that is there now. On another disk it is a copy.
function moveAside(file, kept) {
  try {
    renameSync(file, kept);
  } catch (err) {
    if (err.code !== 'EXDEV') throw err;
    if (entry(file).isSymbolicLink()) symlinkSync(readlinkSync(file), kept);
    else copyFileSync(file, kept, constants.COPYFILE_EXCL);
  }
}

/**
 * replace(root, manifest, item, text) puts the old file, or the text, in its place.
 * The new file is ready before the present one moves away, so a full disk changes nothing.
 * @param {string} root
 * @param {Manifest} manifest
 * @param {Item} item
 * @param {string | null} text
 */
function replace(root, manifest, item, text) {
  const file = join(root, item.path);
  const temp = join(root, tempPath(manifest, item.path));
  mkdirSync(dirname(file), { recursive: true });
  try {
    if (text === null) makeCopy(root, item, temp);
    else {
      writeFileSync(temp, text);
      chmodSync(temp, item.mode);
    }
    const kept = entry(file) && freePath(root, `${STATE}/${manifest.old}/${item.path}`);
    if (kept) moveAside(file, kept);
    try {
      renameSync(temp, file);
    } catch (err) {
      if (kept && !entry(file)) renameSync(kept, file);
      throw err;
    }
    return Boolean(kept);
  } finally {
    rmSync(temp, { force: true });
  }
}

/**
 * restore(root, manifest, { done, since }) puts back what is not the same.
 *   done   true when OpenSpec ended well
 *   since  a file that changed after this time belongs to the user, and stays
 * @param {string} root
 * @param {Manifest} manifest
 * @param {{ done?: boolean, since?: number }} [options]
 * @returns {Restored}
 */
export function restore(root, manifest, { done = false, since = Infinity } = {}) {
  /** @type {Restored} */
  const result = { back: [], replaced: [], left: [], failed: [], old: `${STATE}/${manifest.old}` };

  /** @param {Item} item */
  function restoreOne(item) {
    const { path, link } = item;
    if (isSame(root, item)) return;
    const now = entry(join(root, path));
    const changedSince = now && now.ctimeMs > since;
    const exception = link === undefined && now?.isFile() && EXCEPTIONS.find((e) => e.is(path, manifest));
    const text = exception ? exception.keep(root, path, done) : null;
    if (text !== null && (changedSince || text === readText(root, path))) return;
    if (changedSince || isTaken(root, path)) {
      makeCopy(root, item, freePath(root, `${result.old}/${path}`));
      result.left.push(path);
      return;
    }
    if (replace(root, manifest, item, text)) result.replaced.push(path);
    if (text === null && path !== TOOL_LIST) result.back.push(path);
  }

  for (const item of manifest.items) {
    try {
      restoreOne(item);
    } catch (err) {
      result.failed.push({ path: item.path, reason: err.message });
    }
  }
  return result;
}

/** removeTemps(root, manifest) deletes our half-written files of a run that was killed.
 * @param {string} root @param {Manifest} manifest */
export function removeTemps(root, manifest) {
  const paths = new Set(manifest.items.map((item) => item.path));
  for (const path of paths) {
    const temp = tempPath(manifest, path);
    if (paths.has(temp.replaceAll('\\', '/')) || leaves(root, dirname(temp))) continue;
    try {
      rmSync(join(root, temp), { force: true });
    } catch {
      // It does no harm there.
    }
  }
}
