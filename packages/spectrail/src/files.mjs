// Reads and writes files of the project for `spectrail init`. A path is relative
// to the project root. Nothing here writes outside the project: a link can point
// anywhere, so each write first looks where the path really goes.
import {
  accessSync, chmodSync, closeSync, constants, linkSync, lstatSync, mkdirSync, openSync, readFileSync, readSync, realpathSync,
  renameSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';

const MISSING = new Set(['ENOENT', 'ENOTDIR']);

/** What the user reads after a path that is not written. */
export const OUTSIDE = '(a link that points outside the project)';

/** entry(file) -> what is at this full path, or null. A broken link is something. @param {string} file */
export function entry(file) {
  try {
    return lstatSync(file);
  } catch (err) {
    if (MISSING.has(err.code)) return null;
    throw err;
  }
}

/**
 * leaves(root, path) -> true when a write to the path would go through a link to
 * a place outside the project. A broken link counts too: a write makes its target.
 * @param {string} root
 * @param {string} path
 */
export function leaves(root, path) {
  let file = join(root, path);
  while (file !== root && !entry(file)) file = dirname(file);
  try {
    const real = relative(realpathSync(root), realpathSync(file));
    return real === '..' || real.startsWith(`..${sep}`) || isAbsolute(real);
  } catch {
    return true;
  }
}

/**
 * readText(root, path) -> the text, or null when there is no file. A file that is
 * not UTF-8 is an error: to write it again would damage it.
 * @param {string} root
 * @param {string} path
 */
export function readText(root, path) {
  const file = join(root, path);
  if (!entry(file)) return null;
  const bytes = readFileSync(file);
  const text = bytes.toString('utf8');
  if (!Buffer.from(text).equals(bytes)) throw new Error(`${file} is not UTF-8 text. Spectrail does not change it.`);
  return text;
}

const CHUNK = 1024 * 1024;

/** sameContent(a, b) -> true when two files have the same bytes. It reads in parts, so a
 * file can have any size. @param {string} a full path @param {string} b full path */
export function sameContent(a, b) {
  if (statSync(a).size !== statSync(b).size) return false;
  const files = [];
  try {
    for (const path of [a, b]) files.push({ fd: openSync(path, 'r'), bytes: Buffer.alloc(CHUNK) });
    for (;;) {
      const [x, y] = files.map(({ fd, bytes }) => bytes.subarray(0, readSync(fd, bytes, 0, CHUNK, null)));
      if (!x.equals(y)) return false;
      if (!x.length) return true;
    }
  } finally {
    for (const { fd } of files) closeSync(fd);
  }
}

/** tempName(file) -> a name next to the file, for a write that ends with a rename. @param {string} file */
const tempName = (file) => join(dirname(file), `.${basename(file)}.${process.pid}.tmp`);

// addFile(temp, file) gives the name `file` to a new file, and fails when it is taken.
function addFile(temp, file) {
  try {
    linkSync(temp, file);
  } catch (err) {
    // Some disks have no hard links.
    if (err.code === 'EEXIST' || entry(file)) throw err;
    renameSync(temp, file);
  }
}

// replaceFile(temp, file) keeps the mode, and refuses a file that is read-only.
function replaceFile(temp, file) {
  accessSync(file, constants.W_OK);
  chmodSync(temp, statSync(file).mode & 0o7777);
  renameSync(temp, file);
}

/**
 * writeText(root, path, text, { replace }) writes a file and makes its folders. The
 * file gets its whole text in one step: a stop halfway leaves no half file.
 * Without `replace`, a file that exists is an error, also when it is new since the last look.
 * @param {string} root
 * @param {string} path
 * @param {string} text
 * @param {{ replace?: boolean }} [options]
 */
export function writeText(root, path, text, { replace = false } = {}) {
  if (leaves(root, path)) throw new Error(`${path} is not written ${OUTSIDE}`);
  const file = join(root, path);
  mkdirSync(dirname(file), { recursive: true });
  // A link in the project stays a link: its target gets the text.
  const old = replace && entry(file);
  const target = old ? realpathSync(file) : file;
  const temp = tempName(target);
  try {
    writeFileSync(temp, text);
    if (old) replaceFile(temp, target);
    else addFile(temp, target);
  } finally {
    rmSync(temp, { force: true });
  }
}
