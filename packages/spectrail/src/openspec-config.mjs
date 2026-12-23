// Adds the rules of the modules to openspec/config.yaml. The file belongs to the
// user: the output is their text with new lines in it, and nothing else changes.
// This module only changes text; the caller reads and writes the file.
import { isDeepStrictEqual } from 'node:util';
import { parseDocument, stringify } from 'yaml';
import { fillVars } from './vars.mjs';
import { splice } from './yaml-splice.mjs';

// OpenSpec also takes this schema when the config names none.
const SCHEMA = 'spec-driven';
const BOM = '\uFEFF';

/**
 * The part of the `ai` field of a plugin that goes into the config.
 * @typedef {object} Ai
 * @property {Record<string, string[]>} [rules] by OpenSpec artifact
 * @property {Record<string, string[]>} [guidance] by OpenSpec operation
 * @property {Record<string, string>} [vars]
 *
 * @typedef {object} Entry one list of the config
 * @property {string[]} path for example ['rules', 'specs']
 * @property {string[]} items
 */

// mergeOpenspecConfig(text, ais) -> { text, added, manual }
//   text    the input with the new rules in it, or the input itself
//   added   the added rules, for example 'rules.specs: <rule>'
//   manual  when the text cannot be edited: the missing rules as YAML to paste
/**
 * @param {string} text
 * @param {Ai[]} ais
 * @returns {{ text: string, added: string[], manual: string | null }}
 */
export function mergeOpenspecConfig(text, ais) {
  const bom = text.startsWith(BOM) ? BOM : '';
  const body = text.slice(bom.length);
  const config = read(body);
  // What is there comes from the values, with aliases resolved.
  const missing = wanted(ais)
    .map(({ path, items }) => {
      const list = path.reduce((value, key) => value?.[key], config?.data);
      const present = Array.isArray(list) ? list : [];
      return { path, items: items.filter((item) => !present.includes(item)) };
    })
    .filter(({ items }) => items.length);
  if (!missing.length) return { text, added: [], manual: null };

  const merged = config && knownSchema(config.data) ? insert(body, config, missing) : null;
  if (merged === null) {
    return { text, added: [], manual: stringify(toObject(missing), { lineWidth: 0 }) };
  }
  const added = missing.flatMap(({ path, items }) => items.map((item) => `${path.join('.')}: ${item}`));
  return { text: bom + merged, added, manual: null };
}

// has(now, old) -> true when every value of `old` is in `now` too.
function has(now, old) {
  if (Array.isArray(old)) return Array.isArray(now) && old.every((item) => now.some((other) => isDeepStrictEqual(other, item)));
  if (!old || typeof old !== 'object') return isDeepStrictEqual(now, old);
  return Boolean(now) && typeof now === 'object' && Object.entries(old).every(([key, value]) => has(now[key], value));
}

/**
 * keepsValues(before, after, done) -> false when the config lost values of the user or
 * does not parse. A config that was broken before says nothing: then `done` decides.
 * @param {string} before
 * @param {string} after
 * @param {boolean} done true when OpenSpec ended well
 */
export function keepsValues(before, after, done) {
  const old = read(before);
  if (!old) return done;
  const now = read(after);
  if (!now || old.data === null) return Boolean(now);
  // OpenSpec owns the value of `skillsScope`: a new value is not a loss.
  const changed = now.data?.skillsScope;
  return has(now.data, changed === undefined ? old.data : { ...old.data, skillsScope: changed });
}

/**
 * undoFormat(before, after) -> the config to keep after `openspec init`. OpenSpec 2
 * writes the whole file again to add `skillsScope`, and that moves the comments and
 * the spaces of the user. When this key is the only new value, the result is the old
 * text with this value: in its line, or in one more line. Else it is `after`.
 * @param {string} before
 * @param {string} after
 */
export function undoFormat(before, after) {
  const old = read(before);
  const now = read(after);
  if (!old || !now) return after;
  if (isDeepStrictEqual(old.data, now.data)) return before;
  const text = withScope(before, old.data?.skillsScope === undefined ? 'project' : now.data?.skillsScope);
  return isDeepStrictEqual(read(text)?.data, now.data) ? text : after;
}

// withScope(text, scope) -> the text with this `skillsScope`.
function withScope(text, scope) {
  const line = /^(skillsScope:[ \t]*)[^\s#]+/m;
  if (line.test(text)) return text.replace(line, (_all, key) => `${key}${scope}`);
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  return `${text}${text === '' || text.endsWith('\n') ? '' : eol}skillsScope: ${scope}${eol}`;
}

// insert(body, config, missing) -> the new text, or null. The result must read
// as the old value plus the new rules; anything else is not written.
function insert(body, { doc, data }, missing) {
  const merged = splice(body, doc, toObject(missing));
  if (merged === null) return null;
  const expected = missing.reduce((value, { path, items }) => append(value, path, items), data);
  return isDeepStrictEqual(read(merged)?.data, expected) ? merged : null;
}

// append(value, path, items) -> a copy of value with the items at the end of the list at path.
/**
 * @param {any} value
 * @param {string[]} path
 * @param {string[]} items
 * @returns {any}
 */
function append(value, path, items) {
  const [key, ...rest] = path;
  return { ...value, [key]: rest.length ? append(value?.[key], rest, items) : [...(value?.[key] ?? []), ...items] };
}

// wanted(ais) -> one entry for each list, with the vars filled and no doubles.
/** @returns {Entry[]} */
function wanted(ais) {
  const lists = new Map();
  const collect = (path, items, vars) => {
    const key = path.join('.');
    const entry = lists.get(key) || { path, items: [] };
    entry.items = [...new Set([...entry.items, ...items.map((item) => fillVars(item, vars))])];
    lists.set(key, entry);
  };
  for (const { rules = {}, guidance = {}, vars } of ais) {
    for (const [artifact, items] of Object.entries(rules)) collect(['rules', artifact], items, vars);
    for (const [operation, items] of Object.entries(guidance)) {
      collect(['operations', operation, 'guidance'], items, vars);
    }
  }
  return [...lists.values()];
}

// read(text) -> { doc, data }, or null for text that is not valid YAML.
function read(text) {
  const doc = parseDocument(text);
  if (doc.errors.length) return null;
  try {
    return { doc, data: doc.toJS() }; // fails for an alias with no anchor
  } catch {
    return null;
  }
}

// OpenSpec uses its default schema when the config names none.
const knownSchema = (data) => typeof data?.schema !== 'string' || data.schema === '' || data.schema === SCHEMA;

/** @param {Entry[]} entries */
function toObject(entries) {
  const out = {};
  for (const { path, items } of entries) {
    let node = out;
    for (const key of path.slice(0, -1)) node = node[key] ??= {};
    node[path.at(-1)] = items;
  }
  return out;
}
