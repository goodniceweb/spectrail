# Specs for a product that exists

The specs describe what the product does today. Do not make an OpenSpec change here: a change describes new work.

## 1. Agree on one area

1. If there is no area map, write `openspec/areas.md` now, with the areas you found. The survey is then not lost if this run stops early.
2. If the user has named an area already, take it. If the user asks to continue and the map has an area with some specs and something `Left:`, go on with that area: say so in one sentence, and do not ask. In all other cases, show a short list of the open areas. For each, give one line on what it covers and the material you found. Recommend one, for example the area that the user will change next. Ask which one, and wait for the answer.

## 2. Draft one spec, then ask

1. Now read the documents, the code, and the tests of this area.
2. Split the area into capabilities, one spec each. More than about five is too much for one run: take the most important ones, and put the others in the map after `Left:`.
3. Write the spec of the most important capability to `openspec/specs/<area>/<capability>/spec.md`, or in the layout that the project uses. Names are kebab-case. If Designs is on, put the requirements about screens in specs of their own, for example `<area>/ui`.
4. If there are more to write, and the area had no specs before this run, stop here. Give the path of the spec, and ask if its content and level of detail are right. Wait for the answer. If the user has said that you must not wait, go on.
5. Write the other specs of the area in the same way. After each one, update the line of the area in the map.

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
- If a document describes something that the code does not do, do not write it as a requirement. Put it under `## Open Questions`. If it is a whole area, add it to the map as `planned, no code`.
- Never invent behavior. What you cannot find goes under `## Open Questions`.

## 3. Vocabulary (only if this module is on)

Follow the skill `spectrail-vocabulary` (`.agents/skills/spectrail-vocabulary/SKILL.md`) to fill the dictionary from a glossary of the project, or from the specs you wrote. Then use its terms in these specs and in the map.

## 4. Designs (only if this module is on)

1. Follow the skill `spectrail-screens` (`.agents/skills/spectrail-screens/SKILL.md`) for each requirement about a screen that you wrote.
2. In `spectrail.config.mjs`, add the ids of the specs about screens to the `uiSpecs` option of the pen module. An id is the folder path under `openspec/specs/`. Globs work: `cart/ui/**` covers `cart/ui` and everything below it. Keep the other options and entries.
   - With `pen(...)`: `pen({ designDir: 'design', uiSpecs: ['cart/ui/**'] })`
   - With `preset(...)`: `preset({ pen: { uiSpecs: ['cart/ui/**'] } })`

   Spectrail now lists each requirement in these specs that has no screen comment. That list is useful: do not empty it with `<!-- screen: none -->`. Write `none` only for a requirement that needs no screen. If a requirement needs a screen, but the design does not exist or you could not link it, write no comment and name the requirement in your report.

## 5. Check and report

1. Run `npx openspec validate --all --strict`. Fix every problem in the files you wrote, and run it again until they pass. Report problems in other files; do not fix them.
2. Run `npx spectrail check`. Fix the errors and warnings about the files you wrote in this run. Report those about other files; do not fix them. These messages can stay:
   - `is a UI requirement with no screen`, if the design does not exist or you could not link it;
   - `has no spec`, for a screen of an area that is not done yet;
   - screens that are not exported, because there is no pen.dev key or no pen CLI. Give the user the steps that the command prints.
3. Bring the map up to date: tick the area, or name what is left.
4. Tell the user:
   - which files you wrote, and which sources you used;
   - the requirements that need a screen but have no link, and why (only if Designs is on);
   - the open questions, and each place where the documents and the code disagree;
   - to run `npx spectrail dev`, open the address that it prints, and review the result, because a draft can be wrong;
   - which area could be next, and that "Continue our specs with Spectrail" starts it, also in a new chat. Do not start it.
