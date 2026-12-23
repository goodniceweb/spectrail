// Adds list items and keys to a YAML text by inserting text, so that each byte of
// the input stays. The parsed document only says where the new text goes.
import { isMap, isScalar, isSeq, stringify, visit } from 'yaml';

/**
 * @typedef {object} Insert
 * @property {number} at position in the input
 * @property {number} depth level of the new text; at one position, deeper goes first
 * @property {string[]} lines new lines, or one piece of a flow list
 * @property {boolean} [inline] true for a piece of a flow list
 */

// splice(text, doc, additions) -> the new text, or null for a shape that is hard
// to extend. `additions` is a tree of maps that ends in lists of new strings, and
// `doc` is the parsed `text`, with no byte order mark.
export function splice(text, doc, additions) {
  /** @type {Insert[]} */
  const inserts = [];
  const { contents } = doc;
  if (isNothing(contents)) {
    inserts.push({ at: text.length, depth: 0, lines: render(additions, 0, styleOf({ text, doc }, contents)) });
  } else if (!extendMap({ text, doc, inserts }, contents, additions, 0)) {
    return null;
  }
  inserts.sort((a, b) => a.at - b.at || b.depth - a.depth);
  let out = '';
  let done = 0;
  for (const insert of inserts) {
    out += text.slice(done, insert.at) + piece(text, insert);
    done = insert.at;
  }
  return out + text.slice(done);
}

// A key with no value, or an empty document: no text stands for the value.
const isNothing = (node) => !node || (isScalar(node) && node.source === '' && !node.anchor);

// Only a block map takes a new key, and no map with an anchor changes.
function extendMap(ctx, map, additions, depth) {
  if (!isMap(map) || map.anchor) return false;
  const fresh = {};
  for (const [key, value] of Object.entries(additions)) {
    const pair = map.items.find((p) => isScalar(p.key) && p.key.value === key);
    if (!pair) fresh[key] = value;
    else if (!extendPair(ctx, map, { pair, value }, depth + 1)) return false;
  }
  if (!Object.keys(fresh).length) return true;
  if (map.flow) return false;
  const lines = render(fresh, column(ctx.text, map.range[0]), styleOf(ctx, map));
  ctx.inserts.push({ at: lineEnd(ctx.text, lastOffset(map)), depth, lines });
  return true;
}

function extendPair(ctx, map, { pair, value }, depth) {
  const node = pair.value;
  if (!isNothing(node)) {
    return Array.isArray(value) ? extendList(ctx, node, value, depth) : extendMap(ctx, node, value, depth);
  }
  if (map.flow) return false;
  const style = styleOf(ctx, map);
  const step = Array.isArray(value) ? style.dash : style.step;
  const lines = render(value, column(ctx.text, pair.key.range[0]) + step, style);
  ctx.inserts.push({ at: lineEnd(ctx.text, pair.key.range[1]), depth, lines });
  return true;
}

// OpenSpec ignores a whole list when one item is not a string.
function extendList(ctx, list, items, depth) {
  if (!isSeq(list) || list.anchor) return false;
  if (!list.items.every((i) => isScalar(i) && typeof i.value === 'string')) return false;
  if (!list.flow) {
    const lines = render(items, column(ctx.text, list.range[0]), undefined);
    ctx.inserts.push({ at: lineEnd(ctx.text, lastOffset(list)), depth, lines });
    return true;
  }
  const quoted = items.map((item) => JSON.stringify(item)).join(', ');
  const last = /** @type {any} */ (list.items.at(-1));
  const at = last ? last.range[1] : list.range[0] + 1;
  ctx.inserts.push({ at, depth, lines: [last ? `, ${quoted}` : quoted], inline: true });
  return true;
}

// render(value, col, style) -> the lines of a list or a map in block style.
function render(value, col, style) {
  const pad = ' '.repeat(col);
  if (Array.isArray(value)) return value.map((item) => `${pad}- ${scalar(item)}`);
  return Object.entries(value).flatMap(([key, child]) => {
    const next = col + (Array.isArray(child) ? style.dash : style.step);
    return [`${pad}${scalar(key)}:`, ...render(child, next, style)];
  });
}

function scalar(value) {
  const yaml = stringify(value, { lineWidth: 0 }).trimEnd();
  return yaml.includes('\n') ? JSON.stringify(value) : yaml;
}

// styleOf({ text, doc }, map) -> how far the file indents a map (step) and a list (dash)
// below its key. The map itself decides first, then the whole document.
function styleOf({ text, doc }, map) {
  const find = (node) => {
    const found = { step: undefined, dash: undefined };
    if (node) {
      visit(node, {
        Pair(_, { key, value }) {
          if (!(isMap(value) || isSeq(value)) || value.flow) return;
          const offset = column(text, value.range[0]) - column(text, /** @type {any} */ (key).range[0]);
          // The key starts after its anchor, tag or `?`, so the offset can be too small to use.
          if (offset >= (isMap(value) ? 1 : 0)) found[isMap(value) ? 'step' : 'dash'] ??= offset;
        },
      });
    }
    return found;
  };
  const near = find(map);
  const far = find(doc.contents);
  const dash = near.dash ?? far.dash;
  const step = near.step ?? far.step ?? (dash || 2);
  return { step, dash: dash ?? step };
}

// lastOffset(node) -> where the last content of a node ends; comments after it do not count.
function lastOffset(node) {
  if (isMap(node) && !node.flow) {
    const { key, value } = /** @type {any} */ (node.items.at(-1));
    return isNothing(value) ? key.range[1] : lastOffset(value);
  }
  if (isSeq(node) && !node.flow) return lastOffset(node.items.at(-1));
  return node.range[1];
}

const column = (text, at) => at - (text.lastIndexOf('\n', at - 1) + 1);

// lineEnd(text, at) -> the end of the line with the last character before `at`.
function lineEnd(text, at) {
  const end = text.slice(0, at).trimEnd().length;
  const newline = text.indexOf('\n', end);
  if (newline < 0) return text.length;
  return text[newline - 1] === '\r' ? newline - 1 : newline;
}

// piece(text, insert) -> the text to insert, with the line ending of its neighbor.
/**
 * @param {string} text
 * @param {Insert} insert
 */
function piece(text, insert) {
  const { at, lines, inline } = insert;
  if (inline) return lines[0];
  let newline = text.indexOf('\n', at);
  if (newline < 0) newline = text.lastIndexOf('\n');
  const eol = text[newline - 1] === '\r' ? '\r\n' : '\n';
  // At the end of an empty document the lines go after the text, not after a line.
  const after = at === text.length && (text === '' || text.endsWith('\n'));
  return after ? lines.join(eol) + eol : eol + lines.join(eol);
}
