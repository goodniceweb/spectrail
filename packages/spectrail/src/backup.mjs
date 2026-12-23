// Keeps the files of the user the same while `openspec init` runs. OpenSpec deletes
// its old files and rewrites others without a question, and each version has its own
// list. So: copy everything first, and after it put back what is not the same.
//
// In node_modules/.spectrail/:
//   backup/files/          the copies
//   backup/manifest.json   what was there. It is written last and deleted first: a
//                          folder without it is not a backup
//   backup/alive           touched while OpenSpec runs. Its time says when a run ended.
//                          After the run its name is `ended`
//   unfinished.json        the tools whose setup did not end well
//   old-<time>/            versions that Spectrail replaced or did not put back
import {
  constants, copyFileSync, mkdirSync, readdirSync, readFileSync, renameSync, rmdirSync, rmSync, unlinkSync, utimesSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { entry, leaves, writeText } from './files.mjs';
import { guardedFiles } from './guarded-files.mjs';
import { FILES, removeTemps, restore, STATE } from './restore.mjs';

const BACKUP = `${STATE}/backup`;
const MANIFEST = `${BACKUP}/manifest.json`;
const ALIVE = `${BACKUP}/alive`;
const ENDED = `${BACKUP}/ended`;
const UNFINISHED = `${STATE}/unfinished.json`;
const BEAT = 250;
const SIGNALS = { SIGHUP: 129, SIGINT: 130, SIGTERM: 143 };

/**
 * @typedef {import('./restore.mjs').Manifest} Manifest
 * @typedef {import('./restore.mjs').Restored} Restored
 */

/** unfinishedTools(root) -> the tools whose setup by OpenSpec must run again.
 * @param {string} root @returns {string[]} */
export function unfinishedTools(root) {
  try {
    return JSON.parse(readFileSync(join(root, UNFINISHED), 'utf8'));
  } catch {
    return [];
  }
}

function setUnfinished(root, tool, unfinished) {
  const tools = unfinishedTools(root).filter((name) => name !== tool);
  if (unfinished) tools.push(tool);
  if (tools.length) writeText(root, UNFINISHED, JSON.stringify(tools), { replace: true });
  else rmSync(join(root, UNFINISHED), { force: true });
}

// attempt(work) runs a step of the cleaning. The next run does it again when it fails.
function attempt(work) {
  try {
    work();
  } catch {
    // The files of the user are in their place already.
  }
}

/** makeBackup(root, config) copies the files. OpenSpec must not start when it throws.
 * @param {string} root @param {string} config @returns {Manifest} */
function makeBackup(root, config) {
  if (leaves(root, STATE)) throw new Error('node_modules is a link that points outside the project. Spectrail needs it for a backup.');
  if (entry(join(root, MANIFEST))) throw new Error(`There is a backup in ${BACKUP} already. Run Spectrail again to use it first.`);
  try {
    rmSync(join(root, BACKUP), { recursive: true, force: true });
    const { items } = guardedFiles(root);
    mkdirSync(join(root, FILES), { recursive: true });
    for (const { path, link } of items) {
      if (link !== undefined) continue;
      const copy = join(root, FILES, path);
      mkdirSync(dirname(copy), { recursive: true });
      copyFileSync(join(root, path), copy, constants.COPYFILE_FICLONE);
    }
    const manifest = { config, pid: process.pid, old: `old-${Date.now()}`, items };
    writeText(root, ALIVE, '');
    writeText(root, MANIFEST, JSON.stringify(manifest));
    return manifest;
  } catch (err) {
    attempt(() => rmSync(join(root, BACKUP), { recursive: true, force: true }));
    throw new Error(`Spectrail cannot make a backup, so OpenSpec did not run: ${err.message}`, { cause: err });
  }
}

// close(root, result) removes the backup when every file is in its place. The
// manifest goes first. After an error the backup stays, for the next run.
/** @param {string} root @param {Restored} result @returns {boolean} true when it is closed */
function close(root, { failed }) {
  if (failed.length) {
    // The run ended: the next one may start at once. `alive` keeps its time.
    attempt(() => { if (entry(join(root, ALIVE))) renameSync(join(root, ALIVE), join(root, ENDED)); });
    return false;
  }
  if (entry(join(root, MANIFEST))) unlinkSync(join(root, MANIFEST));
  attempt(() => rmSync(join(root, BACKUP), { recursive: true, force: true }));
  return true;
}

// clean(root) removes our half-written record, and the folder when it is empty.
function clean(root) {
  attempt(() => {
    for (const name of readdirSync(join(root, STATE))) {
      if (/^\.unfinished\.json\.\d+\.tmp$/.test(name)) rmSync(join(root, STATE, name), { force: true });
    }
    rmdirSync(join(root, STATE));
  });
}

/** restoreError(result) -> the error to show when files are not back, or null.
 * @param {Restored} result @returns {Error | null} */
export const restoreError = ({ failed }) => (failed.length ? new Error(
  `Spectrail could not put these files back:\n${failed.map(({ path, reason }) => `  ${path}: ${reason}`).join('\n')}\n`
    + `The copies are in ${FILES}/. Fix the problem (for example, a full disk), then run Spectrail again: it tries again. `
    + 'Do not delete node_modules before that.',
) : null);

/**
 * withBackup(root, setup, work) runs `work` and then puts the files back, also when
 * it fails or when a signal stops this process.
 * @param {string} root
 * @param {{ tool: string, config: string, onStop: (result: Restored) => void }} setup
 *   `onStop` gets the result when a signal stops the process
 * @param {() => Promise<void>} work
 * @returns {Promise<Restored & { error?: Error }>}
 */
export async function withBackup(root, { tool, config, onStop }, work) {
  setUnfinished(root, tool, true);
  const manifest = makeBackup(root, config);
  const beat = setInterval(() => attempt(() => utimesSync(join(root, ALIVE), new Date(), new Date())), BEAT);
  // OpenSpec can write a little longer than this process lives. So the backup stays,
  // and the next run looks again.
  const onExit = () => onStop(restore(root, manifest));
  const onSignal = (signal) => process.exit(SIGNALS[signal]);
  process.once('exit', onExit);
  for (const signal of Object.keys(SIGNALS)) process.once(signal, onSignal);
  /** @type {Error[]} */
  const errors = [];
  try {
    await work();
  } catch (err) {
    errors.push(err);
  } finally {
    clearInterval(beat);
    process.off('exit', onExit);
    for (const signal of Object.keys(SIGNALS)) process.off(signal, onSignal);
  }
  const result = restore(root, manifest, { done: !errors.length });
  const failure = restoreError(result);
  if (failure) errors.push(failure);
  if (close(root, result) && !errors.length) setUnfinished(root, tool, false);
  clean(root);
  return { ...result, error: errors.length ? new Error(errors.map((e) => e.message).join('\n\n')) : undefined };
}

function isRunning(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === 'EPERM';
  }
}

/** @returns {Manifest | null} */
function readManifest(root) {
  if (!entry(join(root, MANIFEST))) return null;
  try {
    const manifest = JSON.parse(readFileSync(join(root, MANIFEST), 'utf8'));
    if (!Array.isArray(manifest.items) || !/^old-\d+$/.test(manifest.old)) throw new Error('It is not complete.');
    return manifest;
  } catch (err) {
    throw new Error(`The backup of your files in ${BACKUP} cannot be read: ${err.message} `
      + `Compare the files in ${FILES} with your project, then delete ${BACKUP} and run this again.`, { cause: err });
  }
}

// filesIn(dir) -> the paths of what is in the folder. A missing folder has nothing.
const filesIn = (dir) => (entry(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((e) => !e.isDirectory()).map((e) => join(e.parentPath, e.name).slice(dir.length + 1).replaceAll('\\', '/')) : []);

/**
 * recover(root) -> what it put back from a run that did not end well, or null when
 * there is no backup. It throws when that run is still busy.
 * @param {string} root
 * @returns {Restored | null}
 */
export function recover(root) {
  if (leaves(root, BACKUP) || !entry(join(root, BACKUP))) return null;
  const manifest = readManifest(root);
  // Without a manifest OpenSpec had not started, or every file was back already.
  if (!manifest) {
    attempt(() => rmSync(join(root, BACKUP), { recursive: true, force: true }));
    clean(root);
    return null;
  }
  const alive = entry(join(root, ALIVE));
  if (alive && isRunning(manifest.pid) && Date.now() - alive.mtimeMs < 20 * BEAT) {
    throw new Error('Another run of Spectrail is busy in this project. Wait for it, then run this again.');
  }
  removeTemps(root, manifest);
  // The last run could not say what it moved to this folder.
  const earlier = filesIn(join(root, STATE, manifest.old));
  // What changed in the last moment before the end is from that run.
  const last = (alive ?? entry(join(root, ENDED)))?.mtimeMs ?? 0;
  const result = restore(root, manifest, { since: last + 4 * BEAT });
  close(root, result);
  clean(root);
  return { ...result, replaced: [...new Set([...earlier, ...result.replaced])] };
}
