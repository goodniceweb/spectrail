// The files that `openspec init` can delete or rewrite: the backup copies them, and
// the plan looks here for links that lead out of the project.
import { readdirSync, readFileSync, readlinkSync, realpathSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { entry, leaves } from './files.mjs';
import { toolFolders } from './tools.mjs';

// The files in the root where OpenSpec before 1.0 put a block of its own.
const ROOT_FILES = [
  'AGENTS.md', 'CLAUDE.md', 'CLINE.md', 'CODEBUDDY.md', 'COSTRICT.md', 'IFLOW.md', 'QODER.md', 'QWEN.md',
];
const MARKER = '<!-- OPENSPEC:START -->';
// A tool folder can hold whole copies of a repository. OpenSpec does not go there.
const SKIP = /(^|\/)(\.git|node_modules)$|^\.[^/]+\/worktrees$/;
// Where OpenSpec writes in a tool folder: a link here takes its writes to another place.
const WRITES = /^\.[^/]+(\/(skills|commands?|prompts|workflows|agents|openspec))?$|^openspec(\/|$)/;
const OLD_COMMAND = /\/(commands?|prompts|workflows)\/(openspec[-/]|opsx-)/;

/** @typedef {{ path: string, mode?: number, link?: string }} Item a file with its mode, or a link with its target */

// hasBlock(root, path) -> true when OpenSpec would edit this file in the root.
function hasBlock(root, path) {
  try {
    return readFileSync(join(root, path), 'utf8').includes(MARKER);
  } catch {
    return false;
  }
}

/**
 * guardedFiles(root) -> `items`: every file and link that is there now, and
 * `outside`: the links where a write of OpenSpec would leave the project.
 * A link is an item of its own. When OpenSpec writes through it to another place in
 * the project, the files there are items too.
 * @param {string} root
 * @returns {{ items: Item[], outside: string[] }}
 */
export function guardedFiles(root) {
  /** @type {Map<string, Item>} */
  const items = new Map();
  const outside = [];
  const seen = new Set();

  function visitLink(path) {
    items.set(path, { path, link: readlinkSync(join(root, path)) });
    const used = WRITES.test(path) || /^(openspec|opsx)/.test(basename(path)) || hasBlock(root, path);
    if (!used) return;
    if (leaves(root, path)) outside.push(path);
    else {
      const target = relative(realpathSync(root), realpathSync(join(root, path))).replaceAll('\\', '/');
      if (target) visit(target);
    }
  }

  function visit(path) {
    if (seen.has(path) || SKIP.test(path)) return;
    seen.add(path);
    const stat = entry(join(root, path));
    if (stat?.isSymbolicLink()) visitLink(path);
    else if (stat?.isDirectory()) for (const name of readdirSync(join(root, path))) visit(`${path}/${name}`);
    else if (stat?.isFile()) items.set(path, { path, mode: stat.mode & 0o7777 });
  }

  for (const path of ['openspec', ...toolFolders(), ...ROOT_FILES]) visit(path);
  return { items: [...items.values()], outside };
}

/** oldFiles(root, items) -> the files that look like those of an older OpenSpec.
 * @param {string} root @param {Item[]} items */
export const oldFiles = (root, items) => {
  const paths = items.map((item) => item.path);
  return [
    ...paths.filter((path) => path === 'openspec/AGENTS.md'),
    ...ROOT_FILES.filter((path) => paths.includes(path) && hasBlock(root, path)),
    ...paths.filter((path) => OLD_COMMAND.test(path)),
  ];
};
