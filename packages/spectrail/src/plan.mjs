// Decides what `spectrail init` and `spectrail add` will write. It writes nothing.
// `apply.mjs` does the actions, and reads each file again before it changes it.
import { readFileSync } from 'node:fs';
import { basename, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { installIdeaCommand } from '@spectrail/kanban';
import { unfinishedTools } from './backup.mjs';
import { stepsByHand } from './by-hand.mjs';
import { configEdit, gitignoreEdit, openspecEdit } from './edits.mjs';
import { entry, leaves, OUTSIDE } from './files.mjs';
import { guardedFiles, oldFiles } from './guarded-files.mjs';
import { MODULES } from './modules.mjs';
import { openspecTarget } from './openspec-setup.mjs';
import { commandText } from './screen.mjs';
import { loadSkill, skillPath, skillState } from './skills.mjs';
import { optionOf } from './source.mjs';
import { customFolders } from './spectrail-config.mjs';
import { writtenFolders } from './tools.mjs';

const PACKAGE = new URL('../package.json', import.meta.url);
const FIRST_SPECS = fileURLToPath(new URL('../skills/spectrail-first-specs', import.meta.url));
const IDEA_COMMAND = '.claude/commands/opsx/idea.md';
const ADD = { npm: ['install', '-D'], pnpm: ['add', '-D'], yarn: ['add', '-D'], bun: ['add', '-d'] };

/**
 * @typedef {import('./detect.mjs').Found} Found
 *
 * @typedef {object} Action
 * @property {'package-json'|'install'|'openspec-init'|'openspec-config'|'skill'|'config'|'gitignore'} kind
 * @property {'+'|'~'} mark `+` for a new file, `~` for a change
 * @property {string} [path]
 * @property {string} [name] package-json: the name of the package
 * @property {string} [command] install
 * @property {string[]} [args] install
 * @property {string[]} [packages] install
 * @property {string} [tool] openspec-init
 * @property {string[]} [folders] openspec-init: where OpenSpec writes
 * @property {any[]} [ais] openspec-config: the `ai` field of the modules
 * @property {import('./skills.mjs').Skill} [skill] skill: the files; without it, the `/opsx:idea` command
 * @property {string} [ideasDir] skill: for the `/opsx:idea` command
 * @property {string} [title] config
 * @property {{ name: string, options: object }[]} [modules] config: the modules to add
 *
 * @typedef {object} Plan
 * @property {Action[]} actions what will be written, in order
 * @property {string[]} notes what the user should know before the yes
 * @property {string[]} kept files that are there with other content, and stay
 * @property {string[]} manual text for the user: what to change by hand
 * @property {string} tool
 * @property {1|2} major the OpenSpec that the project uses or gets
 */

// chosen(found, names) -> for each module: its options, its `ai` field, and `on`
// when the config has it. A module that is on has the options of the config.
function chosen(found, names) {
  const text = found.config.file ? readFileSync(found.config.file, 'utf8') : '';
  return names.map((name) => {
    const module = MODULES.find((m) => m.name === name);
    const on = found.config.modules.includes(name);
    const { option } = module;
    const present = option ? { [option]: optionOf(text, name, option) } : {};
    const options = on ? present : module.options(found);
    return { name, on, options, ai: module.make(options).ai };
  });
}

// A valid npm name that is not the name of a package that we install: npm does not
// install a package in itself.
function packageName(root) {
  const name = basename(root).toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^[._-]+|-+$/g, '').slice(0, 200);
  return !name || name === 'spectrail' ? 'my-project' : name;
}

/** listed(packageJson) -> the names of the packages that package.json has.
 * @param {Record<string, any> | null} packageJson */
export const listed = (packageJson) => Object.keys({
  ...packageJson?.dependencies, ...packageJson?.devDependencies, ...packageJson?.optionalDependencies,
});

/** @returns {Action[]} */
function installActions(found, modules) {
  const has = listed(found.packageJson);
  const { version } = JSON.parse(readFileSync(PACKAGE, 'utf8'));
  const { range } = openspecTarget(found.openspec);
  const wanted = [
    // A project can use the single @spectrail packages. It needs this one for a new module only.
    ...(has.includes('@spectrail/core') && modules.every((m) => m.on) ? [] : [['spectrail', `^${version}`]]),
    ...(range ? [['@fission-ai/openspec', range]] : []),
    ...modules.flatMap((m) => MODULES.find((x) => x.name === m.name).packages.map((name) => [name])),
  ];
  const packages = wanted.filter(([name]) => !has.includes(name)).map((parts) => parts.join('@'));
  if (!packages.length) return [];
  stopAtLinks(found.root, ['package.json', 'node_modules'], found.packageManager);
  const { packageManager, pnpmWorkspace, yarn } = found;
  // At the root of a workspace, pnpm and Yarn 1 want to know that this is on purpose.
  const root = (packageManager === 'pnpm' && pnpmWorkspace && ['-w']) || (yarn === 1 && found.packageJson?.workspaces && ['-W']) || [];
  const args = [...ADD[packageManager], ...root, ...packages];
  return [{ kind: 'install', mark: '~', command: packageManager, args, packages }];
}

// Another program writes to these paths, and it can follow a link.
function stopAtLinks(root, paths, program) {
  const path = paths.find((p) => leaves(root, p));
  if (path) {
    throw new Error(`${path} is a link that points outside the project, and ${program} would write there. `
      + 'This run set up nothing. Replace the link with a real file or folder, then run this again.');
  }
}

/** @returns {{ actions: Action[], notes: string[] }} */
function openspecInit(found, tool, major) {
  const { root } = found;
  if (found.openspec.dir && found.toolSetup(tool) && !unfinishedTools(root).includes(tool)) return { actions: [], notes: [] };
  // Spectrail makes a backup in node_modules before it.
  stopAtLinks(root, ['openspec', '.agents', '.agents/skills', 'node_modules'], 'OpenSpec');
  const { items, outside } = guardedFiles(root);
  stopAtLinks(root, outside, 'OpenSpec');
  const old = oldFiles(root, items);
  const notes = old.length ? [
    `These files look like files of an older OpenSpec: ${old.join(', ')}. OpenSpec can delete or change them. `
      + 'Spectrail puts them back after it. If you do not need them, you can delete them.',
  ] : [];
  const mark = found.openspec.dir ? '~' : '+';
  return { actions: [{ kind: 'openspec-init', mark, tool, folders: ['openspec', ...writtenFolders(tool, major)].map((f) => `${f}/`) }], notes };
}

/** @returns {{ actions: Action[], kept: string[] }} */
function skillActions(root, modules, { tool, major, firstSpecs }) {
  const claude = tool === 'claude';
  const board = modules.find((m) => m.name === 'kanban');
  const command = claude && major === 1 && board;
  const skills = [
    ...(firstSpecs ? [loadSkill(FIRST_SPECS)] : []),
    ...modules.filter((m) => !(command && m === board))
      .flatMap(({ ai }) => (ai.skills ?? []).map((dir) => loadSkill(dir, ai.vars))),
  ];
  const states = skills.map((skill) => ({ skill, state: skillState(root, skill, claude) }));
  /** @type {Action[]} */
  const actions = states.filter(({ state }) => state.missing.length || state.link)
    .map(({ skill, state }) => ({ kind: 'skill', mark: '+', path: skillPath(skill, state), skill }));
  const kept = states.flatMap(({ state }) => state.kept);
  if (!command) return { actions, kept };
  const idea = ideaCommand(root, board.ai.vars.IDEAS_DIR);
  return { actions: [...actions, ...idea.actions], kept: [...kept, ...idea.kept] };
}

/** @returns {{ actions: Action[], kept: string[] }} */
function ideaCommand(root, ideasDir) {
  if (leaves(root, IDEA_COMMAND)) return { actions: [], kept: [`${IDEA_COMMAND} ${OUTSIDE}`] };
  if (!entry(`${root}/${IDEA_COMMAND}`)) {
    return { actions: [{ kind: 'skill', mark: '+', path: IDEA_COMMAND, ideasDir }], kept: [] };
  }
  // The file exists: without `force`, this only compares it.
  const quiet = { log: () => {}, error: () => {} };
  return { actions: [], kept: installIdeaCommand({ root }, { ideasDir, log: quiet }) ? [IDEA_COMMAND] : [] };
}

function moduleNotes(found, modules) {
  const notes = [];
  const pen = modules.find((m) => m.name === 'pen');
  if (pen && !modules.some((m) => m.name === 'reader') && !found.config.modules.includes('reader')) {
    notes.push('Designs next to specs without Readable specs shows only its gallery and the lists of what is missing. '
      + 'To see a screen beside its requirement, add Readable specs too.');
  }
  if (pen && !found.pen.files.length) {
    notes.push(`Designs next to specs: there are no .pen files yet. Save your designs in \`${pen.ai.vars.DESIGN_DIR}/\`.`);
  }
  if (pen && !pen.on && found.pen.otherDirs.length) {
    notes.push(`Designs next to specs uses the folder with the most .pen files: ${found.pen.dir}. `
      + `Other folders have some too: ${found.pen.otherDirs.join(', ')}. You can change designDir in the config.`);
  }
  return notes;
}

// textAction(kind, edit, more) -> the action for an edit that changes the text, or none.
/** @returns {Action[]} */
const textAction = (kind, { path, before, text }, more = {}) => (
  text === before ? [] : [{ kind, mark: before === null ? '+' : '~', path, ...more }]);

/**
 * planSetup(found, answers) -> what to write. It throws when it is not safe to go on.
 * `extras: false` leaves out what does not belong to one module: the skill for the
 * first specs, and .gitignore.
 * @param {Found} found
 * @param {{ modules: string[], tool: string, extras?: boolean }} answers
 * @returns {Plan}
 */
export function planSetup(found, { modules: names, tool, extras = true }) {
  const { root } = found;
  const { major } = openspecTarget(found.openspec);
  const modules = chosen(found, names);
  const ais = modules.map((m) => m.ai);
  const add = modules.filter((m) => !m.on).map(({ name, options }) => ({ name, options }));
  const title = basename(root) || 'Specs';
  const install = installActions(found, modules);

  const file = found.config.file && relative(root, found.config.file);
  const custom = file ? customFolders(readFileSync(found.config.file, 'utf8')) : [];
  if (custom.length) {
    const command = install.length ? commandText(install[0].command, install[0].args) : null;
    throw new Error(stepsByHand({ file, custom, install: command, modules, claude: tool === 'claude' }));
  }
  const setup = openspecInit(found, tool, major);
  const openspec = openspecEdit(root, ais);
  const skills = skillActions(root, modules, { tool, major, firstSpecs: extras });
  const config = configEdit(root, file, { title, modules: add });
  const gitignore = extras ? gitignoreEdit(root) : null;
  return {
    actions: [
      ...(found.packageJson ? [] : [/** @type {Action} */ ({ kind: 'package-json', mark: '+', path: 'package.json', name: packageName(root) })]),
      ...install,
      ...setup.actions,
      ...textAction('openspec-config', openspec, { ais }),
      ...skills.actions,
      ...textAction('config', config, { title, modules: add }),
      ...(gitignore ? textAction('gitignore', gitignore) : []),
    ],
    notes: [...setup.notes, ...moduleNotes(found, modules)],
    kept: skills.kept,
    manual: [...openspec.manual, ...config.manual, ...(gitignore?.manual ?? [])],
    tool,
    major,
  };
}

