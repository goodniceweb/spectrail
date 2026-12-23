// Puts skill folders into the project: `.agents/skills/<name>/`, and for Claude
// Code a link in `.claude/skills/`. A file that is there already stays.
import { mkdirSync, readdirSync, readFileSync, readlinkSync, realpathSync, symlinkSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { entry, leaves, OUTSIDE, readText, writeText } from './files.mjs';
import { fillVars } from './vars.mjs';

const SHARED = '.agents/skills';
const CLAUDE = '.claude/skills';

/**
 * @typedef {object} Skill
 * @property {string} name
 * @property {{ path: string, text: string }[]} files `path` is relative to the skill folder
 *
 * @typedef {object} SkillState
 * @property {{ path: string, text: string }[]} missing the files to write, relative to the root
 * @property {boolean} link true when the link for Claude Code is missing
 * @property {string[]} kept what is there with other content, and stays
 */

/** loadSkill(dir, vars) -> the skill in a package folder, with its `{{NAME}}` filled in.
 * @param {string} dir @param {Record<string, string>} [vars] @returns {Skill} */
export function loadSkill(dir, vars) {
  const files = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => {
    const file = join(e.parentPath, e.name);
    return { path: relative(dir, file).replaceAll('\\', '/'), text: fillVars(readFileSync(file, 'utf8'), vars) };
  });
  return { name: basename(dir), files };
}

// compare(root, dir, files) -> the files that are not in dir, and those with other content.
function compare(root, dir, files) {
  if (leaves(root, dir)) return { missing: [], kept: [`${dir} ${OUTSIDE}`] };
  const missing = [];
  const kept = [];
  for (const { path, text } of files) {
    const target = `${dir}/${path}`;
    if (leaves(root, target)) kept.push(`${target} ${OUTSIDE}`);
    else {
      const present = readText(root, target);
      if (present === null) missing.push({ path: target, text });
      // Git on Windows can change the line ends: that is not an edit.
      else if (present.replaceAll('\r\n', '\n') !== text) kept.push(target);
    }
  }
  return { missing, kept };
}

// real(path) -> where the path really is, or null when nothing is there.
function real(path) {
  try {
    return realpathSync(path);
  } catch {
    return null;
  }
}

// linkState(root, skill) -> { link, kept, missing } for `.claude/skills/<name>`.
function linkState(root, { name, files }) {
  const path = `${CLAUDE}/${name}`;
  const file = join(root, path);
  const target = join(root, SHARED, name);
  const there = entry(file);
  if (!there) {
    if (leaves(root, CLAUDE)) return { link: false, kept: [`${path} ${OUTSIDE}`] };
    // One of the two folders can be a link to the other.
    const same = real(join(root, CLAUDE)) !== null && real(join(root, CLAUDE)) === real(join(root, SHARED));
    return { link: !same, kept: [] };
  }
  const ours = (there.isSymbolicLink() && resolve(dirname(file), readlinkSync(file)) === target)
    || (real(file) !== null && real(file) === real(target));
  if (ours) return { link: false, kept: [] };
  // A system without links has a copy. One that stopped halfway has nothing else in it.
  const copy = compare(root, path, files);
  if (!copy.missing.length && !copy.kept.length) return { link: false, kept: [] };
  const started = there.isDirectory() && !copy.kept.length
    && readdirSync(file).every((name) => files.some((f) => f.path.split('/')[0] === name));
  return started ? { link: false, kept: [], missing: copy.missing } : { link: false, kept: [path] };
}

/** skillState(root, skill, claude) -> what is missing in the project. It writes nothing.
 * @param {string} root @param {Skill} skill @param {boolean} claude @returns {SkillState} */
export function skillState(root, skill, claude) {
  const shared = compare(root, `${SHARED}/${skill.name}`, skill.files);
  // With no shared folder there is nothing to link to.
  if (!claude || leaves(root, `${SHARED}/${skill.name}`)) return { ...shared, link: false };
  const { link, kept, missing = [] } = linkState(root, skill);
  return { missing: [...shared.missing, ...missing], link, kept: [...shared.kept, ...kept] };
}

/** skillPath(skill, state) -> the path to show for what is missing.
 * @param {Skill} skill @param {SkillState} state */
export const skillPath = ({ name }, { missing }) => (
  `${missing.some(({ path }) => path.startsWith(SHARED)) ? SHARED : CLAUDE}/${name}`);

/**
 * writeSkill(root, skill, { claude, symlink }) -> what was there and stays.
 * @param {string} root
 * @param {Skill} skill
 * @param {{ claude: boolean, symlink?: typeof symlinkSync }} options
 */
export function writeSkill(root, skill, { claude, symlink = symlinkSync }) {
  const { missing, link, kept } = skillState(root, skill, claude);
  for (const { path, text } of missing) writeText(root, path, text);
  if (link) linkSkill(root, skill, symlink);
  return kept;
}

function linkSkill(root, { name, files }, symlink) {
  const path = `${CLAUDE}/${name}`;
  const parent = join(root, CLAUDE);
  mkdirSync(parent, { recursive: true });
  try {
    symlink(relative(realpathSync(parent), realpathSync(join(root, SHARED, name))), join(root, path), 'dir');
  } catch (err) {
    if (err.code === 'EEXIST') throw err;
    for (const file of files) writeText(root, `${path}/${file.path}`, file.text);
  }
}
