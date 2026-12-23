// The instructions that this module gives to the AI (see `ai` in @spectrail/core).
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILL = fileURLToPath(new URL('../skills/spectrail-screens', import.meta.url));

// penAi(designDir) -> the `ai` field. The vars:
//   DESIGN_DIR  the folder of the .pen files, relative to the project root
//   PEN_PREFIX  what comes before a file name in a screen comment: `design/`, or
//               nothing when the .pen files are in the root (`./app.pen` finds no screen)
export function penAi(designDir = 'design') {
  const dir = posix.normalize(designDir).replace(/(?<=.)\/$/, '');
  const inRoot = dir === '.';
  const file = inRoot ? 'file.pen#id' : '{{DESIGN_DIR}}/file.pen#id';
  return {
    rules: {
      specs: [
        `Under the text of each requirement about a screen, name its pen.dev screen on its own line: \`<!-- screen: ${file} -->\`. If it needs no screen, write \`<!-- screen: none -->\`.`,
      ],
      design: ['Name the pen.dev screens that the change follows. If a needed screen does not exist, say so.'],
    },
    skills: [SKILL],
    vars: { DESIGN_DIR: dir, PEN_PREFIX: inRoot ? '' : `${dir}/` },
  };
}
