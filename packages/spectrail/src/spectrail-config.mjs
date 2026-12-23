// Writes spectrail.config.mjs and adds a module to one. The file belongs to the
// user: the output is their text with new text in it, and nothing else changes.
// When that is not clearly safe, the text stays and the user gets lines to paste.
// This module only changes text; the caller reads and writes the file.
import { spawnSync } from 'node:child_process';
import { mask, modulesOn } from './source.mjs';

/**
 * @typedef {object} ConfigModule
 * @property {string} name
 * @property {object} options
 *
 * @typedef {object} Insert
 * @property {number} at position in the input
 * @property {string} add
 */

const ESCAPES = { '\\': '\\\\', "'": "\\'", '\n': '\\n', '\r': '\\r' };
const quote = (text) => `'${text.replace(/[\\'\n\r]/g, (c) => ESCAPES[c])}'`;
const key = (name) => (/^[A-Za-z_$][\w$]*$/.test(name) ? name : quote(name));

// value(v) -> the JavaScript text of an option value. A key with no value is left out.
/** @returns {string} */
function value(v) {
  if (typeof v === 'string') return quote(v);
  if (Array.isArray(v)) return `[${v.map(value).join(', ')}]`;
  if (!v || typeof v !== 'object') return String(v);
  const entries = Object.entries(v).filter(([, child]) => child !== undefined && child !== null);
  return entries.length ? `{ ${entries.map(([name, child]) => `${key(name)}: ${value(child)}`).join(', ')} }` : '{}';
}

/** @param {ConfigModule} module */
function call({ name, options }) {
  const args = value(options);
  return `${name}(${args === '{}' ? '' : args})`;
}

/**
 * @param {{ title: string, modules: ConfigModule[] }} config
 * @returns {string}
 */
export function renderConfig({ title, modules }) {
  const names = ['defineConfig', ...modules.map((m) => m.name)].sort();
  return [
    `import { ${names.join(', ')} } from 'spectrail';`,
    '',
    'export default defineConfig({',
    `  title: ${quote(title)},`,
    '  plugins: [',
    ...modules.map((m) => `    ${call(m)},`),
    '  ],',
    '});',
    '',
  ].join('\n');
}

/**
 * addToConfig(text, module) -> { text, manual }
 *   text    the input with the module in it, or the input itself
 *   manual  when the text cannot be edited: the import line and the plugin call
 * @param {string} text
 * @param {ConfigModule} module
 * @returns {{ text: string, manual: string | null }}
 */
export function addToConfig(text, module) {
  const { name } = module;
  const manual = { text, manual: `import { ${name} } from 'spectrail';\n${call(module)}` };
  const { code, unsure } = mask(text, [name, 'plugins']);
  if (unsure) return manual;
  const { on, preset } = modulesOn(text, [name]);
  if (on.length) return { text, manual: null };
  // The preset switches the module off: a call next to it is for the user to decide.
  if (preset) return manual;

  const imported = addImport(text, code, name);
  const listed = addPlugin(text, code, call(module));
  if (!imported || !listed) return manual;
  const merged = insert(text, [...imported, ...listed]);
  return parses(merged) ? { text: merged, manual: null } : manual;
}

// addImport(text, code, name) -> the inserts that import the name, or null.
// The file needs exactly one `from 'spectrail'`, in an `import { ... }`.
/** @returns {Insert[] | null} */
function addImport(text, code, name) {
  const froms = [...code.matchAll(/(?<![\w$.])from\s*(?=['"])/g)]
    .filter((m) => /^(['"])spectrail\1/.test(text.slice(m.index + m[0].length)));
  if (froms.length !== 1) return null;
  const before = code.slice(0, froms[0].index);
  const found = before.match(/(?<![\w$.])import\s*\{([^{}]*)\}\s*$/);
  if (!found) return null;
  const start = found.index + found[0].indexOf('{') + 1;
  const inside = found[1];
  // A comment or an alias in the braces: not simple.
  if (text.slice(start, start + inside.length) !== inside || !/^\s*([\w$]+\s*(,\s*|$))+$/.test(inside)) return null;
  const names = [...inside.matchAll(/[\w$]+/g)].map((m) => ({ name: m[0], at: start + m.index }));
  if (names.some((n) => n.name === name)) return [];
  return [placeName(text, names, name)];
}

// placeName(text, names, name) -> in a sorted list the name goes to its sorted
// place, and in a list with another order at the end. The other names do not move.
/**
 * @param {string} text
 * @param {{ name: string, at: number }[]} names
 * @param {string} name
 * @returns {Insert}
 */
function placeName(text, names, name) {
  const sorted = names.every((n, i) => i === 0 || names[i - 1].name < n.name);
  const next = sorted ? names.find((n) => n.name > name) : undefined;
  const near = next ?? names.at(-1);
  // The indentation, when the name next to the new one has its own line.
  const indent = text.slice(text.lastIndexOf('\n', near.at) + 1, near.at);
  const gap = /^\s*$/.test(indent) ? eolOf(text) + indent : ' ';
  return next ? { at: next.at, add: `${name},${gap}` } : { at: near.at + near.name.length, add: `,${gap}${name}` };
}

const EXPORTED = /(?<![\w$.])export\s+default\s+(?:defineConfig\s*\(\s*)?\{/;

// isExported(code, at) -> true when `at` is a direct property of the object in
// `export default {` or `export default defineConfig({`.
function isExported(code, at) {
  const object = code.match(EXPORTED);
  if (!object) return false;
  let depth = 0;
  for (let i = object.index + object[0].length - 1; i < at; i += 1) {
    if ('{[('.includes(code[i])) depth += 1;
    if ('}])'.includes(code[i])) depth -= 1;
    if (depth === 0) return false;
  }
  return depth === 1;
}

// addPlugin(text, code, plugin) -> the inserts that add the call at the end of
// the `plugins: [` list of the default export, or null. It must be the only such
// list, and it must close with a line `  ],`.
/** @returns {Insert[] | null} */
function addPlugin(text, code, plugin) {
  const lists = [...code.matchAll(/(?<![\w$.])plugins\s*:\s*\[/g)];
  // A quoted 'plugins' key can take the place of the list.
  if (lists.length !== 1 || /(['"])plugins\1\s*\]?\s*:/.test(code) || !isExported(code, lists[0].index)) return null;
  const open = lists[0].index + lists[0][0].length - 1;
  const close = closing(code, open);
  const line = code.lastIndexOf('\n', close) + 1;
  if (line <= open || text.slice(line, close + 2) !== '  ],' || !/^[ \t\r]*(\n|$)/.test(code.slice(close + 2))) {
    return null;
  }
  const indent = text.slice(open, line).match(/\n([ \t]+)\S/)?.[1] ?? '    ';
  const added = [{ at: line, add: `${indent}${plugin},${eolOf(text)}` }];
  const last = code.slice(0, line).trimEnd();
  if (!/[[,]$/.test(last)) added.push({ at: last.length, add: ',' });
  return added;
}

/**
 * customFolders(text) -> which of `root` and `openspecDir` the config sets to another
 * place than the usual one. When the exported object is not plain to see, each
 * property with that name counts.
 * @param {string} text
 */
export function customFolders(text) {
  const usual = { root: ['.', './'], openspecDir: ['openspec', './openspec', 'openspec/', './openspec/'] };
  const { code } = mask(text, Object.keys(usual));
  return Object.keys(usual).filter((name) => (
    [...code.matchAll(new RegExp(`(?<=[{,]\\s*)(['"]?)${name}\\1\\s*(?::\\s*(['"])([^'"]*)\\2\\s*[,}]|[:,}])`, 'g'))].some((found) => {
      if (EXPORTED.test(code) && !isExported(code, found.index)) return false;
      if (found[3] === undefined) return true;
      const end = found.index + found[0].trimEnd().lastIndexOf(found[2]);
      return !usual[name].includes(text.slice(end - found[3].length, end));
    })));
}

// closing(code, open) -> the position of the `]` for the `[` at `open`, or -1.
function closing(code, open) {
  let depth = 0;
  for (let at = open; at < code.length; at += 1) {
    if (code[at] === '[') depth += 1;
    if (code[at] === ']') depth -= 1;
    if (depth === 0) return at;
  }
  return -1;
}

const eolOf = (text) => (text.includes('\r\n') ? '\r\n' : '\n');

/**
 * @param {string} text
 * @param {Insert[]} inserts
 */
function insert(text, inserts) {
  let out = text;
  // From the end, so that the earlier positions stay right.
  for (const { at, add } of [...inserts].sort((a, b) => b.at - a.at)) out = out.slice(0, at) + add + out.slice(at);
  return out;
}

// Node reads the text as a module and does not run it.
const parses = (text) => spawnSync(process.execPath, ['--input-type=module', '--check'], { input: text }).status === 0;
