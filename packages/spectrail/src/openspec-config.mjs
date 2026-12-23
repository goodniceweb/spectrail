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
