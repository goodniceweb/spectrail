// The modules that `spectrail init` offers. The titles and the descriptions are
// the approved text of the screen: do not change them without the owner.
import { kanban } from '@spectrail/kanban';
import { pen } from '@spectrail/pen';
import { reader } from '@spectrail/reader';
import { vocabulary } from '@spectrail/vocabulary';

/**
 * @typedef {object} Module
 * @property {string} name the name in the config
 * @property {string} title
 * @property {string} description
 * @property {(options?: object) => any} make gives the plugin
 * @property {string[]} packages other packages to install for this module
 * @property {(found: import('./detect.mjs').Found) => boolean} preselect
 * @property {(found: import('./detect.mjs').Found) => object} options the plugin options for this project
 * @property {string} [option] the option that the rules and the skills of the module use
 */

/** @type {Module[]} */
export const MODULES = [
  {
    name: 'reader',
    title: 'Readable specs',
    description: 'Browse your specs as a website instead of opening Markdown files one by one. '
      + 'Every requirement gets its own link you can share.',
    make: reader,
    packages: [],
    preselect: () => true,
    options: () => ({}),
  },
  {
    name: 'pen',
    title: 'Designs next to specs',
    description: 'Draw screens in pen.dev, a design tool your AI can use too. Each screen appears beside '
      + 'the requirement it belongs to, and you see which screens have no spec and which UI requirements '
      + 'have no design. Needs a pen.dev account.',
    make: pen,
    packages: ['@pen.dev/cli'],
    preselect: (found) => found.pen.files.length > 0,
    options: (found) => ({ designDir: found.pen.dir }),
    option: 'designDir',
  },
  {
    name: 'kanban',
    title: 'Progress board',
    description: 'See every idea and change as a card, from "exploring" to "done". Cards move by themselves '
      + 'as your AI finishes tasks. You never update it.',
    make: kanban,
    packages: [],
    preselect: () => true,
    options: () => ({}),
    option: 'ideasDir',
  },
  {
    name: 'vocabulary',
    title: 'Shared vocabulary',
    description: 'Agree on one word for each thing: always "player", never "user" or "member". You and your '
      + 'AI stop talking past each other, and Spectrail flags the words you ruled out. The idea comes from '
      + 'Domain-Driven Design.',
    make: vocabulary,
    packages: [],
    preselect: () => false,
    options: () => ({}),
    option: 'file',
  },
];

/** preselected(found) -> the names of the modules that are on before the user chooses.
 * A project with a config shows what it has.
 * @param {import('./detect.mjs').Found} found */
export const preselected = (found) => (
  found.config.file ? found.config.modules : MODULES.filter((m) => m.preselect(found)).map((m) => m.name));
