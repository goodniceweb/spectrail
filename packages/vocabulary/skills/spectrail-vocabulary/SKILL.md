---
name: spectrail-vocabulary
description: Use when the user wants to start or change the project dictionary, when it is missing or empty, when a new term or concept needs one agreed name, when two words are used for the same thing, or when Spectrail reports a banned word.
---

Keep one word for each thing in the project dictionary: `{{DICTIONARY}}`

**Limits**
- Ask the user before you ban a word. A ban affects everything the team writes. The only exception: a word that a glossary of the project rules out in explicit words, such as "avoid" or "do not use".
- Keep the entries that exist. Change or remove one only if the user agrees.
- Do not rename things in the code, unless the user asks for that.

## The format

Spectrail reads two forms. Group the entries under `##` headings.

**A list entry** gives a term, its meaning, and the words not to use for it:

```markdown
# Dictionary

## Game

- **seat** — a numbered position at the table that holds one player. Do not use: slot (for seats).
```

- Start the line with `- **term** —`. Indent the next lines of a long entry by two spaces.
- `Do not use:` is optional. Separate the words with commas, and end with a period.

**A table** gives only the words not to use. The first header cell must start with `Do not write` or `Do not use`:

```markdown
# Dictionary

## Words to replace

| Do not write | Write instead |
|---|---|
| participant, member | player |
```

**Limits in parentheses.** If a word is wrong in one sense only, name that sense in parentheses: `slot (for seats)`. "Time slot" is then still fine: Spectrail lists the word for a person to review and does not report it in the check. A ban with no limit applies to every sense.

A limit after the last word applies to the whole list if no other word has a limit. To limit only one word, do not put it last: `Do not use: slot (for seats), chair.`

## Fill an empty dictionary

1. Look for an existing glossary first: files with a name such as `glossary`, `dictionary`, `terms`, or `CONTEXT.md`, and glossary sections in the README and the product documents.
2. If there is one, copy its terms into `{{DICTIONARY}}`, in the format above. Keep its meanings. Do not change or delete the glossary.
   - If it rules out a word in explicit words, such as "avoid" or "do not use", copy that as a ban, and list it in your report. If it rules the word out in one sense only, keep that sense as the limit in parentheses.
   - "Also called", "also known as", or a list of synonyms is not a ban. If you are not sure, ask the user.
3. If there is none, take the terms from the specs in `openspec/specs/`. If there are no specs, take them from the README and the product documents.
4. Choose the words that carry meaning in this product: roles, things, states, and actions. Leave out common words and technical terms that everybody knows. About 10 to 30 terms are enough to start.
5. Write each meaning in one sentence, from what the project says. If the meaning is not clear, ask the user. Do not invent it.
6. Write the terms with no other bans. Then show the user the places where the project uses two words for one thing. Recommend one word for each, and ask which words to ban. Add only the bans that the user confirms.

## Settle a new term

1. Search the dictionary for the concept. If it has a term, use that term.
2. If not, suggest one term and its meaning in one sentence. Name the other words that the project uses for it. Ask the user to confirm the term, and which of the other words to ban.
3. Add the entry to `{{DICTIONARY}}`, under the heading where it fits.
4. Use the term in the files that you are writing now.

## Check

Run `npx spectrail check` in the project root. It reports each banned word in the Markdown files under `openspec/`, with the file, the line, and the word to write instead. It skips code, "quoted" text, and archived changes.

- In a file that you wrote: use the approved term.
- In another file: tell the user, and offer to correct it.
- If the word is right in that place, the ban is too wide. Ask the user if it should get a limit in parentheses.
- `no dictionary at ...`: the file does not exist yet. Create it.
