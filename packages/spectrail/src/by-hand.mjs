// The steps for a project that Spectrail cannot set up: its config uses other folders.
import { mergeOpenspecConfig } from './openspec-config.mjs';
import { addToConfig } from './spectrail-config.mjs';

/**
 * stepsByHand(info) -> the steps as text, with the lines to paste.
 * @param {object} info
 * @param {string} info.file the Spectrail config
 * @param {string[]} info.custom what it sets: `root`, `openspecDir`
 * @param {string | null} info.install the command that installs what is missing
 * @param {{ name: string, on: boolean, options: object, ai: any }[]} info.modules
 * @param {boolean} info.claude
 */
export function stepsByHand({ file, custom, install, modules, claude }) {
  const calls = modules.filter((m) => !m.on).map((m) => addToConfig('', m).manual);
  const { text: rules } = mergeOpenspecConfig('', modules.map((m) => m.ai));
  const skills = modules.flatMap(({ ai }) => (ai.skills ?? []).map((dir) => (
    [`  ${dir}`, ...Object.entries(ai.vars ?? {}).map(([name, value]) => `    {{${name}}} -> ${value || '(nothing)'}`)].join('\n'))));
  const steps = [
    ...(install ? [`Run in the folder of your package.json:\n\n  ${install}`] : []),
    ...(calls.length ? [`Add to ${file}, with each call in \`plugins\`. If it uses \`preset(\`, remove \`<module>: false\` there instead:\n\n${calls.join('\n')}`] : []),
    ...(rules ? [`Add to the config.yaml in your OpenSpec folder. Put the lines under \`rules:\` and \`operations:\` if these keys are there already:\n\n${rules.trimEnd()}`] : []),
    ...(skills.length ? [`Copy these folders to .agents/skills/${claude ? ' and .claude/skills/' : ''} of your project, and replace the names in {{ }}:\n\n${skills.join('\n')}`] : []),
  ];
  return `${file} sets ${custom.map((name) => `\`${name}\``).join(' and ')}. Spectrail can set up only a project with the usual folders. `
    + `This run set up nothing. Do this by hand:\n\n${steps.map((step, i) => `${i + 1}. ${step}`).join('\n\n')}`;
}
