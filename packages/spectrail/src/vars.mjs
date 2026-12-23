// The `{{NAME}}` placeholders in the rules and the skill files of a plugin.

// fillVars(text, vars) -> the text with each known `{{NAME}}` replaced by its value.
// A value can be empty. A name with no value stays as it is.
/**
 * @param {string} text
 * @param {Record<string, string>} [vars]
 * @returns {string}
 */
export function fillVars(text, vars = {}) {
  return text.replace(/\{\{(\w+)\}\}/g, (all, name) => (Object.hasOwn(vars, name) ? vars[name] : all));
}
