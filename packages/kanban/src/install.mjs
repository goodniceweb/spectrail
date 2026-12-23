// Writes the `/opsx:idea` command for Claude Code into the project.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TEMPLATE = join(dirname(fileURLToPath(import.meta.url)), '..', 'commands', 'idea.md');
const TARGET = ['.claude', 'commands', 'opsx', 'idea.md'];

// installIdeaCommand(ctx, { ideasDir, force, log }) -> exit code: 1 when the file exists and is different.
// `openspec update` deletes only the command files of its own workflows, so this file stays.
/**
 * @param {{ root: string }} ctx
 * @param {{ ideasDir: string, force?: boolean, log?: { log: (text: string) => void, error: (text: string) => void } }} options
 */
export function installIdeaCommand(ctx, { ideasDir, force = false, log = console }) {
  const content = readFileSync(TEMPLATE, 'utf8').replaceAll('{{IDEAS_DIR}}', ideasDir);
  const target = join(ctx.root, ...TARGET);
  if (existsSync(target)) {
    if (readFileSync(target, 'utf8') === content) {
      log.log(`[kanban] ${TARGET.join('/')} is up to date`);
      return 0;
    }
    if (!force) {
      log.error(`[kanban] ${TARGET.join('/')} exists and is different. Add --force to replace it.`);
      return 1;
    }
  }
  mkdirSync(dirname(target), { recursive: true });
  if (existsSync(target)) writeFileSync(target, content);
  else {
    // In one step: a stop halfway leaves no half file.
    const temp = `${target}.${process.pid}.tmp`;
    writeFileSync(temp, content);
    renameSync(temp, target);
  }
  log.log(`[kanban] wrote ${TARGET.join('/')} (ideas folder: ${ideasDir}/)`);
  return 0;
}
