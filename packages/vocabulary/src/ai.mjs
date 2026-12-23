// The instructions that this module gives to the AI (see `ai` in @spectrail/core).
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILL = fileURLToPath(new URL('../skills/spectrail-vocabulary', import.meta.url));
const USE_TERMS = 'Use the approved terms of `{{DICTIONARY}}` and never a banned synonym.';

/** What the user tells the AI when there is no dictionary yet. */
export const START_DICTIONARY = 'Ask your AI: "Start our dictionary with Spectrail"';

// vocabularyAi(file) -> the `ai` field. DICTIONARY is the path of the dictionary, with no `./`.
export function vocabularyAi(file = 'openspec/dictionary.md') {
  return {
    rules: {
      proposal: [USE_TERMS],
      specs: [
        USE_TERMS,
        'If the change brings a new concept, agree on one term with the user and add it to `{{DICTIONARY}}`.',
      ],
      design: [USE_TERMS],
      tasks: [USE_TERMS],
    },
    skills: [SKILL],
    vars: { DICTIONARY: posix.normalize(file) },
  };
}
