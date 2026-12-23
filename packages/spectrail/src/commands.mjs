// The commands of this package for the command line. Both `spectrail` programs use
// them: npm links the one of @spectrail/core when a project has both packages.
import { homedir } from 'node:os';
import { exec } from './exec.mjs';

/** run(name, args) loads the code only when the command runs. @param {'runInit'|'runAdd'} name @param {string[]} args */
async function run(name, args) {
  const isTTY = Boolean(process.stdin.isTTY && process.stdout.isTTY);
  const [commands, { ask, progress }] = await Promise.all([import('./init.mjs'), import('./prompts.mjs')]);
  return commands[name](args, {
    cwd: process.cwd(),
    exec,
    ask,
    log: console.log,
    nodeVersion: process.version,
    home: homedir(),
    isTTY,
    progress: isTTY ? progress : undefined,
  });
}

/** @type {Record<string, import('@spectrail/core/cli').Command>} */
export const commands = {
  init: { describe: 'set up Spectrail in this project', run: (args) => run('runInit', args) },
  add: { describe: 'add a module: reader, pen, kanban, vocabulary', run: (args) => run('runAdd', args) },
};
