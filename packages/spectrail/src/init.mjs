// The commands `spectrail init` and `spectrail add`: read the flags, look at the
// project, ask, and only then write.
import { existsSync, realpathSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { applySetup } from './apply.mjs';
import { recover, restoreError } from './backup.mjs';
import { detect } from './detect.mjs';
import { MODULES, preselected } from './modules.mjs';
import { nodeProblem, openspecTarget } from './openspec-setup.mjs';
import { listed, planSetup } from './plan.mjs';
import { endText, fileList, HELP, leftText, MODULE_NAMES, OPENING } from './screen.mjs';
import { toolProblem } from './tools.mjs';

/**
 * The questions. Each gives null on Ctrl+C.
 * @typedef {object} Ask
 * @property {(found: import('./detect.mjs').Found) => Promise<string[] | null>} modules
 * @property {(found: import('./detect.mjs').Found) => Promise<string | null>} tool
 * @property {(plan: import('./plan.mjs').Plan) => Promise<boolean | null>} confirm
 *
 * @typedef {object} System what a command needs from the computer
 * @property {string} cwd
 * @property {import('./exec.mjs').Exec} exec
 * @property {Ask} ask
 * @property {(text: string) => void} log
 * @property {string} nodeVersion
 * @property {string} home
 * @property {boolean} isTTY true when a person can answer
 * @property {Record<string, string | undefined>} [env]
 * @property {import('./apply.mjs').System['progress']} [progress]
 */

const FLAGS = /** @type {const} */ ({
  tool: { type: 'string' },
  yes: { type: 'boolean', short: 'y' },
  help: { type: 'boolean', short: 'h' },
});

// moduleNames(list) -> the names, once each. It throws for an unknown name or an empty list.
function moduleNames(list) {
  const names = [...new Set(list.map((name) => name.trim()).filter(Boolean))];
  const unknown = names.filter((name) => !MODULES.some((m) => m.name === name));
  if (unknown.length) throw new Error(`Unknown module: ${unknown.join(', ')}\n${MODULE_NAMES}`);
  if (!names.length) throw new Error(`Name at least one module.\n${MODULE_NAMES}`);
  return names;
}

/**
 * readFlags(command, args) -> the answers that the flags give.
 * @param {'init'|'add'} command
 * @param {string[]} args
 * @returns {{ modules?: string[], tool?: string, yes: boolean, help: boolean }}
 */
function readFlags(command, args) {
  let parsed;
  try {
    parsed = command === 'add'
      ? parseArgs({ args, options: FLAGS, allowPositionals: true })
      : parseArgs({ args, options: { ...FLAGS, modules: { type: 'string' } } });
  } catch (err) {
    throw new Error(`${err.message}\n\n${HELP[command]}`, { cause: err });
  }
  const { tool, yes = false, help = false } = parsed.values;
  if (help) return { yes, help };
  const { modules } = /** @type {{ modules?: string }} */ (parsed.values);
  const list = command === 'add' ? parsed.positionals : modules?.split(',');
  return { modules: list && moduleNames(list), tool: tool?.trim().toLowerCase(), yes, help };
}

// checkProject(command, found, system) throws when Spectrail cannot work here.
/** @param {'init'|'add'} command @param {import('./detect.mjs').Found} found @param {System} system */
function checkProject(command, found, { nodeVersion }) {
  if (command === 'add' && !found.config.file) {
    throw new Error('This project has no Spectrail config. Run: npx spectrail init');
  }
  if (command === 'init' && !found.config.file && found.configsBelow.length) {
    throw new Error(`This project has a Spectrail config in a subfolder: ${found.configsBelow.join(', ')}. `
      + 'Run this in that folder, or delete that file to set up Spectrail here.');
  }
  if (found.workspaceRoot) {
    throw new Error(`This folder is part of the workspace in ${found.workspaceRoot}. `
      + 'Packages are installed there. Go to that folder, then run this again.');
  }
  if (found.pnp) {
    throw new Error("Yarn Plug'n'Play makes no node_modules folder, and Spectrail needs one. Put this line in .yarnrc.yml:\n\n"
      + '  nodeLinker: node-modules\n\nThen run `yarn install`, and run this again.');
  }
  const { openspec, packageJson, packageManager } = found;
  // The version is not known yet, so the wrong one could be set up.
  if (!openspec.installed && listed(packageJson).includes('@fission-ai/openspec')) {
    throw new Error('package.json has @fission-ai/openspec, but it is not in node_modules. '
      + `Run \`${packageManager} install\` first, then run this again.`);
  }
  const { major, tooOld } = openspecTarget(openspec);
  if (tooOld) {
    throw new Error(`This project uses OpenSpec ${openspec.version}. Spectrail needs 1.14.0 or newer. `
      + 'Install a newer @fission-ai/openspec, run `openspec update`, then run this again.');
  }
  const problem = nodeProblem(nodeVersion, major);
  if (problem) throw new Error(problem);
}

function needTerminal(command) {
  const modules = command === 'add' ? '<module>' : '--modules <names>';
  throw new Error(`There is no terminal to ask you in. Give the answers as flags:\n  spectrail ${command} ${modules} --tool <id> --yes\n`
    + `Without --modules or --tool, --yes takes the usual answers.\n${MODULE_NAMES}`);
}

/**
 * answers(found, flags, ask) -> the modules and the tool, or null on Ctrl+C.
 * @param {import('./detect.mjs').Found} found
 * @param {{ modules?: string[], tool?: string, yes: boolean }} flags
 * @param {Ask} ask
 */
async function answers(found, { modules, tool, yes }, ask) {
  const names = modules ?? (yes ? preselected(found) : await ask.modules(found));
  if (!names) return null;
  const chosenTool = tool ?? (yes ? found.tools[0] ?? 'agents' : await ask.tool(found));
  return chosenTool === null ? null : { modules: names, tool: chosenTool };
}

// checkFolder(cwd, home) throws in the home folder. A file there is not of one project.
function checkFolder(cwd, home) {
  if (existsSync(home) && realpathSync(cwd) === realpathSync(home)) {
    throw new Error('This is your home folder. Go to the folder of your project, then run this again.');
  }
}

// putBackFirst(cwd, log) -> the files that it put back or rewrote: a run that was
// killed can have left files of the user in the backup. It throws when some are still not back.
function putBackFirst(cwd, log) {
  const result = recover(cwd);
  if (!result) return [];
  const text = leftText(result);
  if (text) log(`The last run did not end well.\n${text}`);
  const error = restoreError(result);
  if (error) throw error;
  // A rewritten OpenSpec config is in `replaced` only.
  return [...new Set([...result.back, ...result.replaced])].filter((path) => !result.left.includes(path));
}

/** @param {'init'|'add'} command @param {string[]} args @param {System} system */
async function setUp(command, args, system) {
  const { cwd, exec, ask, log, home, isTTY, env = process.env, progress } = system;
  const flags = readFlags(command, args);
  if (flags.help) {
    log(HELP[command]);
    return 0;
  }
  if (!isTTY && !flags.yes) needTerminal(command);
  checkFolder(cwd, home);
  const back = putBackFirst(cwd, log);
  const found = await detect(cwd, { exec, env, home });
  checkProject(command, found, system);
  const { major } = openspecTarget(found.openspec);
  const checkTool = (tool) => {
    const problem = toolProblem(tool, major);
    if (problem) throw new Error(problem);
  };
  if (flags.tool !== undefined) checkTool(flags.tool);

  if (command === 'init') log(`\n${OPENING}\n`);
  const chosen = await answers(found, flags, ask);
  if (!chosen) return stopped(log, back);
  checkTool(chosen.tool);
  const plan = planSetup(found, { ...chosen, extras: command === 'init' });
  if (plan.actions.length) {
    log(`\nProject: ${found.root}\n`);
    log([fileList(plan), ...plan.notes].join('\n\n'));
    if (!flags.yes && !(await ask.confirm(plan))) return stopped(log, back);
  } else {
    log('\nEverything is in place. There is nothing to write.');
  }
  const { error, ...result } = await applySetup(found, plan, { exec, log, env, progress });
  const left = leftText(result);
  if (left) log(`\n${left}`);
  if (error) throw error;
  log(`\n${endText(command, { ...plan, modules: chosen.modules })}\n`);
  return 0;
}

function stopped(log, back) {
  log(back.length ? `Stopped. Spectrail only put back files from the last run: ${back.join(', ')}` : 'Stopped. Nothing was changed.');
  return 1;
}

/** @param {'init'|'add'} command @param {string[]} args @param {System} system */
async function guarded(command, args, system) {
  try {
    return await setUp(command, args, system);
  } catch (err) {
    system.log(`[spectrail] ERROR: ${err.message}`);
    return 1;
  }
}

/** runInit(args, system) -> exit code. @param {string[]} args @param {System} system */
export const runInit = (args, system) => guarded('init', args, system);

/** runAdd(args, system) -> exit code. @param {string[]} args @param {System} system */
export const runAdd = (args, system) => guarded('add', args, system);
