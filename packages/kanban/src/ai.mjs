// The instructions that this module gives to the AI (see `ai` in @spectrail/core).
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILL = fileURLToPath(new URL('../skills/spectrail-idea', import.meta.url));

// kanbanAi(ideasDir) -> the `ai` field. IDEAS_DIR has no `./` and no `/` at the end.
export function kanbanAi(ideasDir = 'openspec/ideas') {
  return {
    rules: {
      proposal: [
        'If the change starts from a file in `{{IDEAS_DIR}}/`, add `change: <change-name>` to the frontmatter of that file.',
      ],
    },
    guidance: {
      apply: ['Mark a task `- [x]` in tasks.md as soon as it is done. The progress board reads these marks.'],
    },
    skills: [SKILL],
    vars: { IDEAS_DIR: posix.normalize(ideasDir).replace(/(?<=.)\/$/, '') },
  };
}
