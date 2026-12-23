// The questions of `spectrail init` in the terminal. No decisions here: the tests
// use other functions in this place.
import { posix } from 'node:path';
import { confirm, isCancel, multiselect, select, spinner } from '@clack/prompts';
import { MODULES, preselected } from './modules.mjs';
import { TOOL_CHOICES } from './tools.mjs';

const answer = (value) => (isCancel(value) ? null : value);

// wrap(text) -> the text in lines of 72 characters or fewer, below a title.
const wrap = (text) => text.replace(/(.{1,72})(?: |$)/g, '  $1\n').trimEnd();

// foundText(pen) -> what to show at the designs module.
function foundText({ files, dir }) {
  const here = files.filter((file) => posix.dirname(file) === dir);
  if (!here.length) return '';
  return `            found: ${here.length === 1 ? here[0] : `${here.length} files in ${dir}/`}`;
}

/** @type {import('./init.mjs').Ask} */
export const ask = {
  async modules(found) {
    // After the answer, the prompt prints the labels again: then the titles are enough.
    let short = false;
    const onKey = (_, key) => { short = ['return', 'enter', 'escape'].includes(key?.name) || Boolean(key?.ctrl); };
    process.stdin.on('keypress', onKey);
    const options = MODULES.map((m) => ({
      value: m.name,
      get label() {
        if (short) return m.title;
        return `${m.title}${m.name === 'pen' ? foundText(found.pen) : ''}\n${wrap(m.description)}\n`;
      },
    }));
    try {
      return answer(await multiselect({
        message: 'What would you like to add?   (space to select, enter to continue)',
        options,
        initialValues: preselected(found),
        showInstructions: false,
      }));
    } finally {
      process.stdin.off('keypress', onKey);
    }
  },

  async tool(found) {
    return answer(await select({
      message: 'Which AI tool do you use?', options: TOOL_CHOICES, initialValue: found.tools[0] ?? 'claude',
    }));
  },

  async confirm() {
    return answer(await confirm({ message: 'Continue?' }));
  },
};

/**
 * progress(text) -> a function that ends it. `accessible` prints lines and not an
 * animation. The animation takes the keyboard, and then Ctrl+C does not reach npm:
 * it would go on after Spectrail stopped.
 * @param {string} text
 */
export function progress(text) {
  const line = spinner({ accessible: true, onCancel: () => process.exit(130) });
  line.start(`${text}. This can take a few minutes.`);
  return (done) => line.stop(done);
}
