---
name: spectrail-first-specs
description: Use when the user asks for the first specs of a project, says "Draft our first specs with Spectrail" or "Continue our specs with Spectrail", wants specs for a product area that has none yet, asks which areas still have no specs, or starts a new product in an empty project.
---

Get a project from no specs to useful specs, one area at a time. This works for a product that exists already and for one that is only an idea. The user reviews the result in the Spectrail dashboard.

**Limits**
- One area in each run.
- Write only below `openspec/` and in `spectrail.config.mjs`. Do not change or write product code.
- Do not commit, and leave no temporary files behind.

Run every command from the project root: the folder with `spectrail.config.mjs`.

## 1. Look at the setup

1. Read `spectrail.config.mjs`. If it does not exist, ask the user to run `npx spectrail init`, and stop. Note which modules are on:
   - Designs: the config calls `pen(`.
   - Vocabulary: the config calls `vocabulary(`.
   - A config that calls `preset(` has both, except a module set to `false`.
2. Read `openspec/config.yaml` (or `config.yml`). Follow its `context` and its `rules` when you write.
3. Run `npx openspec list --specs` and `npx openspec list`. Keep the specs and the changes that exist, and use the same folder layout.
4. Read the area map, `openspec/areas.md`, if it exists.

## 2. Look at the material

If there is an area map, look only for what changed: new folders, new documents, and specs that the map does not have. If there is none:

1. List the files that can describe the product: product documents, READMEs, old design documents, glossaries, saved ideas in `openspec/ideas/`, tests, and `.pen` files. Look at names and paths only. Skip dependencies and build output, such as `node_modules/`.
2. Read the main README and at most a few short overviews, enough to name the areas. Do not read every document. Never open a `.pen` file with file tools: it is encrypted.

## 3. Choose the path

An area is a part of the product that a user would name, such as "checkout" or "game rules". Ask one question: **does code in this project already do what the area is about?**

- **Yes:** the specs describe what is there. Read `existing-product.md` in the folder of this skill, and follow it.
- **No:** the behavior is still a plan, so it goes into an OpenSpec change. Read `new-product.md` in the folder of this skill, and follow it.

These count as "no":
- an empty project;
- a fresh starter project, for example from `create-next-app` or `rails new`, with no behavior of its own;
- documents, ideas, or designs with no code for them;
- a planned area of a product that exists.

If the project has code for some areas, start with `existing-product.md`. Do not ask the user if the project is "greenfield" or "brownfield": you can see it. Say in one sentence what you found, so that the user can correct you.

## The area map

`openspec/areas.md` says which areas have specs. The next run, maybe in another chat, starts from it. Both paths use this form:

```markdown
# Areas

- [x] cart — specs: cart/items, cart/totals
- [ ] checkout — specs: checkout/payment. Left: refunds, shipping. Material: src/checkout/, docs/payments.md
- [ ] accounts — no specs. Material: src/accounts/
- [ ] gift cards — planned, no code. Change: add-gift-cards
```

- One line for each area, the most useful one to do next first. Tick an area when each capability that matters has a spec.
- The specs on disk win. If the map and `npx openspec list --specs` disagree, correct the map.
- Keep the lines and the order that the user changed.
- Do not push for a full map. Specs for the area that the user will change next are worth more than specs for everything.
