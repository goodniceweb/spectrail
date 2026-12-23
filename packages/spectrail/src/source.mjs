// Reads a config file as text, without running it.

// All comments and strings of a JavaScript text, from left to right.
const COMMENTS_AND_STRINGS = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g;

const blank = (part) => part.replace(/[^\r\n]/g, ' ');

// mask(text, keep) -> { code, unsure }
//   code    the text with spaces in place of comments and of what is in strings,
//           so that each position stays. A string in `keep` stays: it can be a key.
//   unsure  true when a regular expression or `${}` is there: then we cannot be
//           sure where a comment or a string ends.
/**
 * @param {string} text
 * @param {string[]} keep
 */
export function mask(text, keep) {
  let nested = false;
  const code = text.replace(COMMENTS_AND_STRINGS, (token) => {
    if (token.startsWith('/')) return blank(token);
    nested ||= token.startsWith('`') && token.includes('${');
    const inside = token.slice(1, -1);
    return keep.includes(inside) ? token : token[0] + blank(inside) + token.at(-1);
  });
  // A `/` that is left starts a regular expression, or it is a division.
  return { code, unsure: nested || code.includes('/') };
}

// localNames(text, code, name) -> what the config calls the module: the names of
// the imports from 'spectrail' or from the package of the module.
function localNames(text, code, name) {
  const imports = [...code.matchAll(/(?<![\w$.])import\s*\{([^{}]*)\}\s*from\s*(?=['"])/g)];
  return imports.flatMap((found) => {
    const from = text.slice(found.index + found[0].length);
    if (!new RegExp(`^(['"])(spectrail|@spectrail/${name})\\1`).test(from)) return [];
    return found[1].split(',').flatMap((part) => {
      const [imported, as, alias] = part.trim().split(/\s+/);
      if (imported !== name) return [];
      return [as === 'as' ? alias : name];
    });
  });
}

// The calls of `name`: `name(` or `...name(`, but not `other.name(`, and not
// `name() {`, which makes a function or a method.
const calls = (code, name) => [...code.matchAll(new RegExp(
  `(?<![\\w$]|(?<!\\.\\.)\\.)${name.replaceAll('$', '\\$')}\\s*\\((?![^()]*\\)\\s*\\{)`, 'g',
))];

// The text between the parentheses of each `preset(` call.
function presetArgs(text, code) {
  return ['preset', ...localNames(text, code, 'preset')].flatMap((name) => calls(code, name)).map((call) => {
    const from = call.index + call[0].length;
    let depth = 1;
    let to = from;
    for (; to < code.length && depth > 0; to += 1) {
      if (code[to] === '(') depth += 1;
      if (code[to] === ')') depth -= 1;
    }
    return code.slice(from, to);
  });
}

// modulesOn(text, names) -> { on, preset }
//   on      the modules of `names` that the config has on: imported and called,
//           or in a `preset(` call that does not switch it off
//   preset  true when the config calls `preset(`
/**
 * @param {string} text
 * @param {string[]} names
 */
export function modulesOn(text, names) {
  const { code } = mask(text, names);
  const presets = presetArgs(text, code);
  const inPreset = (name) => presets.some((args) => !new RegExp(`(?<![\\w$])${name}['"]?\\s*:\\s*false\\b`).test(args));
  const called = (name) => localNames(text, code, name).some((local) => calls(code, local).length > 0);
  return { on: names.filter((name) => inPreset(name) || called(name)), preset: presets.length > 0 };
}
