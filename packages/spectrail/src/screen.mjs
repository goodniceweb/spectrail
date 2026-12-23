// The text that `spectrail init` and `spectrail add` print. The opening text and
// the names are approved: do not change them without the owner.
import { START_DICTIONARY } from '@spectrail/vocabulary';
import { MODULES } from './modules.mjs';
import { TOOL_CHOICES } from './tools.mjs';

export const OPENING = `Spectrail adds optional modules to OpenSpec, a way to write down what your
product should do before your AI builds it.`;

export const MODULE_NAMES = `The modules are:\n${MODULES.map((m) => `  ${m.name.padEnd(12)} ${m.title}`).join('\n')}`;

const FLAGS = `  --tool <id>       your AI tool: ${TOOL_CHOICES.map((t) => t.value).join(', ')},
                    or another tool id of OpenSpec
  --yes, -y         do not ask; take the usual answers
  --help, -h        this text`;

export const HELP = {
  init: `Usage: spectrail init [--modules <names>] [--tool <id>] [--yes]

Sets up Spectrail in the current folder. It asks for what you do not give.

  --modules <names> what to add, with commas: reader,kanban
${FLAGS}

${MODULE_NAMES}`,
  add: `Usage: spectrail add <module>... [--tool <id>] [--yes]

Adds modules to a project that has Spectrail.

${FLAGS}

${MODULE_NAMES}`,
};

/** commandText(command, args) -> the command as text that the user can paste.
 * @param {string} command @param {string[]} args */
export const commandText = (command, args) => (
  [command, ...args.map((arg) => (/^[\w./:=-]+$/.test(arg) ? arg : JSON.stringify(arg)))].join(' '));

const row = (mark, path, note = '') => `  ${mark} ${path.padEnd(32)} ${note}`.trimEnd();

/** fileList(plan) -> the changes, for the last question.
 * @param {{ actions: import('./plan.mjs').Action[], tool: string }} plan */
export function fileList({ actions, tool }) {
  const find = (kind) => actions.find((a) => a.kind === kind);
  const rows = [];
  const install = find('install');
  if (find('package-json')) rows.push(row('+', 'package.json', '(your project has none at the root)'));
  else if (install) rows.push(row('~', 'package.json', 'the new packages'));
  const setup = find('openspec-init');
  if (setup) rows.push(row(setup.mark, setup.folders.join(', '), 'written by OpenSpec'));
  const config = find('config');
  if (config) rows.push(row(config.mark, config.path));
  const rules = find('openspec-config');
  if (rules) rows.push(row(rules.mark, rules.path, 'rules for your AI, yours to edit'));
  const skills = actions.filter((a) => a.kind === 'skill');
  if (skills.some((a) => a.skill)) {
    rows.push(row('+', `.agents/skills/${tool === 'claude' ? ', .claude/skills/' : ''}`, 'instructions for your AI'));
  }
  for (const { mark, path } of skills.filter((a) => !a.skill)) rows.push(row(mark, path, 'instructions for your AI'));
  const gitignore = find('gitignore');
  if (gitignore) rows.push(row(gitignore.mark, gitignore.path));

  const commands = [];
  if (install) commands.push(`  ${commandText(install.command, install.args)}`);
  if (setup) commands.push(`  openspec init --tools ${tool}`);
  return [
    'These files will be added or changed:', ...rows,
    ...(commands.length ? ['These commands will run:', ...commands] : []),
  ].join('\n');
}

/**
 * @typedef {object} Left what the user should know at the end
 * @property {string[]} kept files that were there with other content
 * @property {string[]} manual what to change by hand
 * @property {string[]} [back] files that went back to how they were before OpenSpec ran
 * @property {string[]} [left] files that did not go back
 * @property {string[]} [replaced] what is in `old`: the versions that Spectrail replaced
 * @property {string} [old] the folder of these versions
 */

const list = (paths) => paths.map((path) => `  ${path}`).join('\n');

// deleteHint(back) -> what the user can delete. The OpenSpec config is never in it.
function deleteHint(back) {
  const config = back.find((path) => /^openspec\/config\.ya?ml$/.test(path));
  if (!config) return '\nIf they come from an older OpenSpec and you do not need them, you can delete them.';
  if (back.length === 1) return '';
  return `\nIf they come from an older OpenSpec and you do not need them, you can delete the other files. Keep ${config}.`;
}

/** leftText(left) -> what stayed, what came back, and what to do by hand; or an empty text.
 * @param {Partial<Left>} result */
export function leftText({ kept = [], manual = [], back = [], left = [], replaced = [], old }) {
  const parts = [];
  if (back.length) {
    parts.push(`These files changed or were deleted while OpenSpec ran. Spectrail put them back:\n${list(back)}${deleteHint(back)}`);
  }
  if (replaced.length) parts.push(`The replaced versions, also your own edits from that time, are in ${old}/: ${replaced.join(', ')}`);
  if (left.length) {
    parts.push(`Spectrail did not put these files back, because they changed since or something else is in their place:\n${list(left)}\n`
      + `How they were before OpenSpec ran: ${old}/`);
  }
  if (kept.length) parts.push(`These were there already with other content. They stay as they are:\n${list(kept)}`);
  if (manual.length) parts.push(`To finish by hand:\n\n${manual.join('\n')}`);
  return parts.join('\n\n');
}

// What to do after `add`. Shared vocabulary is empty until the AI starts the dictionary.
const afterAdd = (modules) => (modules.includes('vocabulary')
  ? [START_DICTIONARY, 'Then run:    npx spectrail dev'] : ['Next, run:        npx spectrail dev']);

/** endText(command, plan) -> the next steps.
 * @param {'init'|'add'} command @param {{ tool: string, major: 1|2, modules: string[] }} plan */
export function endText(command, { tool, major, modules }) {
  const next = command === 'add' ? afterAdd(modules) : [
    '1. Tell your AI:  "Draft our first specs with Spectrail"',
    '2. Then run:      npx spectrail dev',
    '',
    `Later, to plan a change, type ${major === 1 ? '/opsx:propose' : '/openspec-propose'} in your AI tool.`,
  ];
  const where = tool === 'claude' ? [] : ['', 'Skills are in .agents/skills/. If your tool does not read that folder, '
    + 'it still gets the rules in openspec/config.yaml.'];
  return [...next, ...where].join('\n');
}
