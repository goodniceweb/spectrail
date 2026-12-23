---
name: spectrail-first-specs
description: Use when the user asks for the first specs of a project, says "Draft our first specs with Spectrail", or wants specs for a product area that has none yet.
---

Draft OpenSpec specs for one area of a product that exists already. The user then reviews them in the Spectrail dashboard.

**Limits**
- One area in each run.
- Write only to `openspec/specs/`, the dictionary, and `spectrail.config.mjs`. Do not change product code.
- Do not make an OpenSpec change, except in an empty project (last section). A change describes new work; these specs describe what is there.
- Do not commit.

Run every command from the project root: the folder with `spectrail.config.mjs`.

## 1. Look at the setup and the material

1. Read `spectrail.config.mjs`. If it does not exist, ask the user to run `npx spectrail init`, and stop. Note which modules are on:
   - Designs: the config calls `pen(`.
   - Vocabulary: the config calls `vocabulary(`.
   - A config that calls `preset(` has both, except a module set to `false`.
2. Read `openspec/config.yaml` (or `config.yml`). Follow its `context` and its `rules.specs` when you write.
3. Run `npx openspec list --specs`. Keep the specs that exist, and use the same folder layout.
4. List the files that can describe the product: product documents, READMEs, old design documents, glossaries, tests, and `.pen` files. Look at names and paths only. Skip dependencies and build output, such as `node_modules/`.
5. Read the main README and at most a few short overviews, enough to name the areas. Do not read every document. Never open a `.pen` file with file tools: it is encrypted.

If there is no product code and no document about the product, go to "Empty project".

## 2. Agree on one area

An area is a part of the product that a user would name, such as "checkout" or "game rules". Show a short list of areas. For each, give one line on what it covers and the material you found. Recommend one to start with. Ask the user which one, and wait for the answer. If the user has named an area already, do not ask.

## 3. Draft the specs of that area

1. Now read the documents, the code, and the tests of this area.
2. Split the area into capabilities, one spec each. More than about five is too much for one run: take the most important ones, and name the others in your report.
3. Write each spec to `openspec/specs/<area>/<capability>/spec.md`, or in the layout that the project uses. Names are kebab-case. If Designs is on, put the requirements about screens in specs of their own, for example `<area>/ui`.

A spec has this form:

```markdown
# cart/items Specification

## Purpose

Lets a shopper collect products before paying, and keeps the total correct.

## Requirements

### Requirement: Add a product

The cart SHALL add the product that the shopper selects, with the quantity 1.

#### Scenario: Add a product to an empty cart

- **GIVEN** an empty cart
- **WHEN** the shopper adds the product "Blue mug"
- **THEN** the cart has one product, "Blue mug", with the quantity 1

## Open Questions

- What is the largest quantity of one product? The code has no limit, and no document names one.
```

`npx openspec validate --strict` reports a spec that breaks one of these:
- `## Purpose` has at least 50 characters.
- The text of each requirement has `SHALL` or `MUST` in capitals. In the heading alone, it does not count.
- That text has at most 500 characters. Put one behavior in each requirement.
- Each requirement has at least one `#### Scenario:` with text under it.

Check these yourself. OpenSpec 1 accepts a scenario with no steps, so a passed validation does not prove them:
- Each scenario has a WHEN step and a THEN step, and a test can check the result. GIVEN is optional.
- `## Open Questions` is a level-2 heading at the end of the file. Leave it out if there are no questions.

What to write:
- Describe what the product does, as a user or another system sees it. Leave out class names, function names, and libraries.
- If a document and the code disagree, write what the code does. Put the conflict under `## Open Questions`, with both sources.
- If a document describes something that the code does not do, do not write it as a requirement. Put it under `## Open Questions`.
- If there are documents but no code yet, the documents are the source. Say in your report that the specs describe planned behavior.
- Never invent behavior. What you cannot find goes under `## Open Questions`.

## 4. Vocabulary (only if this module is on)

Follow the skill `spectrail-vocabulary` (`.agents/skills/spectrail-vocabulary/SKILL.md`) to fill the dictionary from a glossary of the project, or from the specs you wrote. Then use its terms in these specs.

## 5. Designs (only if this module is on)

1. Follow the skill `spectrail-screens` (`.agents/skills/spectrail-screens/SKILL.md`) for each requirement about a screen that you wrote.
2. In `spectrail.config.mjs`, add the ids of the specs about screens to the `uiSpecs` option of the pen module. An id is the folder path under `openspec/specs/`. Globs work: `cart/ui/**` covers `cart/ui` and everything below it. Keep the other options and entries.
   - With `pen(...)`: `pen({ designDir: 'design', uiSpecs: ['cart/ui/**'] })`
   - With `preset(...)`: `preset({ pen: { uiSpecs: ['cart/ui/**'] } })`

   Spectrail now lists each requirement in these specs that has no screen comment. That list is useful: do not empty it with `<!-- screen: none -->`. Write `none` only for a requirement that needs no screen. If a requirement needs a screen, but the design does not exist or you could not link it, write no comment and name the requirement in your report.

## 6. Check and report

1. Run `npx openspec validate --all --strict`. Fix every problem in the files you wrote, and run it again until they pass. Report problems in other files; do not fix them.
2. Run `npx spectrail check`. Fix the errors and warnings about the files you wrote in this run. Report those about other files; do not fix them. These messages can stay:
   - `is a UI requirement with no screen`, if the design does not exist or you could not link it;
   - `has no spec`, for a screen of an area that is not done yet;
   - screens that are not exported, because there is no pen.dev key or no pen CLI. Give the user the steps that the command prints.
3. Tell the user:
   - which files you wrote, and which sources you used;
   - the requirements that need a screen but have no link, and why (only if Designs is on);
   - the open questions, and each place where the documents and the code disagree;
   - to run `npx spectrail dev`, open the address that it prints, and review the result, because a draft can be wrong;
   - which area could be next. Do not start it.

## Empty project

There is nothing to describe yet, so do not write specs. Ask the user what the product should do, and for whom. Then suggest one small first change, and offer to start it. If the user agrees, use the OpenSpec propose workflow that this project has:
- the skill `openspec-propose` (typed as `/openspec-propose`), or
- the command `/opsx:propose`, in OpenSpec 1.

If it has neither, run `npx openspec new change "<name>"`, then `npx openspec status --change "<name>"`, and follow its next step until all artifacts are complete. Write the plan only; do not build it. Then do step 6 for the change. In a project this new, the warnings `no dictionary at ...` (Vocabulary) and `no screens are exported` (Designs) are expected. Do not make a dictionary or a design to remove them.
