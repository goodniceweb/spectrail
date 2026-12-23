// The new text of the files that Spectrail changes: the OpenSpec config, the
// Spectrail config, and .gitignore. The plan and the later write both use this, so
// a file that changed in between is read again. Nothing here writes.
import { entry, leaves, OUTSIDE, readText } from './files.mjs';
import { mergeOpenspecConfig } from './openspec-config.mjs';
import { modulesOn } from './source.mjs';
import { addToConfig, renderConfig } from './spectrail-config.mjs';

/**
 * @typedef {object} Edit
 * @property {string} path
 * @property {string | null} before the text now; null for no file
 * @property {string | null} text the new text; the same as `before` when there is nothing to write
 * @property {string[]} manual what the user has to change by hand
 */

/** openspecConfigPath(root) -> OpenSpec reads `config.yml` when there is no `config.yaml`.
 * @param {string} root */
export const openspecConfigPath = (root) => (
  !entry(`${root}/openspec/config.yaml`) && entry(`${root}/openspec/config.yml`) ? 'openspec/config.yml' : 'openspec/config.yaml');

/** openspecEdit(root, ais) -> the OpenSpec config with the rules of the modules.
 * @param {string} root @param {any[]} ais @returns {Edit} */
export function openspecEdit(root, ais) {
  const path = openspecConfigPath(root);
  const outside = leaves(root, path);
  const before = outside ? null : readText(root, path);
  const { text, manual } = mergeOpenspecConfig(before ?? 'schema: spec-driven\n', ais);
  if (!outside && manual === null) return { path, before, text, manual: [] };
  const rules = manual ?? mergeOpenspecConfig('', ais).text;
  return {
    path,
    before,
    text: before,
    manual: [`Spectrail does not change ${path}${outside ? ` ${OUTSIDE}` : ''}. Add these rules by hand. If the file has \`rules:\` or `
      + '`operations:` already, put the new lines under that key. Do not write the key a second time: '
      + `OpenSpec then ignores the whole file.\n\n${rules}`],
  };
}

/**
 * configEdit(root, file, { title, modules }) -> the Spectrail config with the modules.
 * @param {string} root
 * @param {string | null} file the config of the project, or null when it has none
 * @param {{ title: string, modules: { name: string, options: object }[] }} config
 * @returns {Edit}
 */
export function configEdit(root, file, { title, modules }) {
  const path = file ?? 'spectrail.config.mjs';
  if (leaves(root, path)) {
    const manual = modules.map((module) => byHand(path, addToConfig('', module).manual));
    return { path, before: null, text: null, manual };
  }
  const before = readText(root, path);
  if (before === null) return { path, before, text: renderConfig({ title, modules }), manual: [] };
  let text = before;
  const manual = [];
  for (const module of modules) {
    const result = addToConfig(text, module);
    text = result.text;
    if (result.manual) manual.push(modulesOn(text, [module.name]).preset ? switchOn(path, module.name, result.manual) : byHand(path, result.manual));
  }
  return { path, before, text, manual };
}

const byHand = (path, lines) => `Spectrail does not change ${path}: it is not clear where the new lines go. `
  + `Add the import, and put the call in \`plugins\`:\n\n${lines}\n`;

// The preset has every module, except one that is `false`.
function switchOn(path, name, lines) {
  const options = lines.slice(lines.lastIndexOf(`${name}(`) + name.length + 1, -1);
  return `${path} uses \`preset(\` with \`${name}: false\`, and that switches the module off. `
    + (options ? `Replace \`${name}: false\` with \`${name}: ${options}\`.\n` : `Remove \`${name}: false\`.\n`);
}

/** gitignoreEdit(root) -> .gitignore with the lines that are missing. @param {string} root @returns {Edit} */
export function gitignoreEdit(root) {
  const path = '.gitignore';
  const wanted = ['.spectrail', 'node_modules'];
  if (leaves(root, path)) {
    const manual = [`Spectrail does not change .gitignore ${OUTSIDE}. It should have:\n\n${wanted.map((w) => `${w}/\n`).join('')}`];
    return { path, before: null, text: null, manual };
  }
  const before = readText(root, path);
  const old = before ?? '';
  const present = old.split(/\r?\n/).map((line) => line.trim().replace(/^\/|\/$/g, ''));
  const missing = wanted.filter((name) => !present.includes(name));
  if (!missing.length) return { path, before, text: before, manual: [] };
  const eol = old.includes('\r\n') ? '\r\n' : '\n';
  const text = `${old}${old && !old.endsWith('\n') ? eol : ''}${missing.map((name) => `${name}/${eol}`).join('')}`;
  return { path, before, text, manual: [] };
}
