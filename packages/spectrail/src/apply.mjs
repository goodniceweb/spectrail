// Does the actions of a plan. Each step reads the files again: the user can change
// one while the question is on the screen.
import { join, relative } from 'node:path';
import { installIdeaCommand } from '@spectrail/kanban';
import { restoreError, withBackup } from './backup.mjs';
import { projectCopy } from './detect.mjs';
import { configEdit, gitignoreEdit, openspecConfigPath, openspecEdit } from './edits.mjs';
import { leaves, OUTSIDE, writeText } from './files.mjs';
import { openspecInitArgs } from './openspec-setup.mjs';
import { commandText, leftText } from './screen.mjs';
import { writeSkill } from './skills.mjs';

/**
 * @typedef {import('./detect.mjs').Found} Found
 * @typedef {import('./plan.mjs').Action} Action
 *
 * @typedef {object} System
 * @property {import('./exec.mjs').Exec} exec
 * @property {(text: string) => void} log
 * @property {(text: string) => (done: string) => void} [progress] shows that a slow step runs; the result ends it
 * @property {typeof import('node:fs').symlinkSync} [symlink]
 *
 * @typedef {Partial<import('./screen.mjs').Left> & { error?: Error }} Result
 */

/**
 * run(system, step) runs one command. A failure is an error with the whole command and its output.
 * @param {System} system
 * @param {{ text: string, command: string, args: string[], options: { cwd: string, env?: Record<string, string> }, shown: string }} step
 */
async function run({ exec, log, progress }, { text, command, args, options, shown }) {
  const stop = progress ? progress(text) : (log(`${text}...`), () => {});
  const { code, stdout, stderr } = await exec(command, args, options);
  stop(code === 0 ? `${text}: done` : `${text}: failed`);
  if (code === 0) return;
  const output = [stdout, stderr].map((part) => part.trim()).filter(Boolean).join('\n');
  throw new Error(`This command failed:\n  ${shown}\n\n${output}\n\n`
    + 'Fix the problem, then run Spectrail again. It continues where it stopped.');
}

// save(root, edit) writes the new text of a file, if there is one.
function save(root, { path, before, text, manual }) {
  if (text !== null && text !== before) writeText(root, path, text, { replace: before !== null });
  return { manual };
}

/** installed(root) -> the OpenSpec in the project. It throws when there is none. @param {string} root */
function installed(root) {
  const copy = projectCopy(root);
  if (copy) return copy;
  throw new Error(`OpenSpec is not in ${join(root, 'node_modules')} after the install. Spectrail runs it from there. `
    + 'Look at the settings of your package manager: it must make a node_modules folder here.');
}

/** @type {Record<Action['kind'], (found: Found, action: any, system: System & { claude: boolean }) => Promise<Result>>} */
const STEPS = {
  async 'package-json'({ root }, { path, name }) {
    writeText(root, path, `${JSON.stringify({ name, private: true }, null, 2)}\n`);
    return {};
  },

  async install({ root }, { command, args }, system) {
    await run(system, { text: 'Installing packages', command, args, options: { cwd: root }, shown: commandText(command, args) });
    installed(root);
    return {};
  },

  async 'openspec-init'({ root }, { tool }, system) {
    const { version, dir } = installed(root);
    const args = openspecInitArgs({ tool, version });
    // OpenSpec deletes its old Codex prompts from the home folder. With this value it
    // looks in a folder that does not exist, because `init` stays in the project.
    const env = { CODEX_HOME: join(root, 'node_modules/.spectrail-no-codex-home') };
    const onStop = (result) => system.log([leftText(result), restoreError(result)?.message].filter(Boolean).join('\n\n'));
    return withBackup(root, { tool, config: openspecConfigPath(root), onStop }, () => run(system, {
      text: 'Setting up OpenSpec',
      command: process.execPath,
      args: [join(dir, 'bin/openspec.js'), ...args],
      options: { cwd: root, env },
      shown: commandText('npx openspec', args),
    }));
  },

  async 'openspec-config'({ root }, { ais }) {
    return save(root, openspecEdit(root, ais));
  },

  async skill({ root }, { path, skill, ideasDir }, { claude, symlink }) {
    if (skill) return { kept: writeSkill(root, skill, { claude, symlink }) };
    if (leaves(root, path)) return { kept: [`${path} ${OUTSIDE}`] };
    const quiet = { log: () => {}, error: () => {} };
    return { kept: installIdeaCommand({ root }, { ideasDir, log: quiet }) ? [path] : [] };
  },

  async config({ root, config }, { title, modules }) {
    return save(root, configEdit(root, config.file && relative(root, config.file), { title, modules }));
  },

  async gitignore({ root }) {
    return save(root, gitignoreEdit(root));
  },
};

/**
 * applySetup(found, plan, system) -> what the user should know after it. It stops at
 * the first error, and the error is in the result: what is there counts then too.
 * @param {Found} found
 * @param {import('./plan.mjs').Plan} plan
 * @param {System} system
 * @returns {Promise<import('./screen.mjs').Left & { error?: Error }>}
 */
export async function applySetup(found, plan, system) {
  const kept = new Set(plan.kept);
  const manual = new Set(plan.manual);
  let restored = {};
  let error;
  for (const action of plan.actions) {
    try {
      const result = await STEPS[action.kind](found, action, { ...system, claude: plan.tool === 'claude' });
      for (const path of result.kept ?? []) kept.add(path);
      for (const text of result.manual ?? []) manual.add(text);
      if (result.back) restored = result;
      error = result.error;
    } catch (err) {
      error = err;
    }
    if (error) break;
  }
  return { ...restored, kept: [...kept], manual: [...manual], error };
}
