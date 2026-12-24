# Specs for a product that is not built yet

There is no behavior to describe yet, so do not write to `openspec/specs/`: these files say what the product does today. Plan a small first change instead. Its requirements become specs when the change is built and archived.

## 1. Learn what the product is

If a change from an earlier run is not built or not archived yet, do not plan another one. Say what is left to do for it, and offer to help with that. Go on only if the user wants a second change now.

1. Read the material that you found: product documents, saved ideas, and the names of the designs. If Designs is on, the skill `spectrail-screens` says how to look at a `.pen` file.
2. You need the answers to these questions. Take them from the material and from what the user said already:
   - Who is it for, and what problem does it solve for them?
   - What is the one thing that a user must be able to do first?
   - What is not part of the first version?
   - What is decided already, for example the platform, the language, or a service that it must use?
3. Ask only for what is missing, in one message, in plain words. Suggest an answer where you can, so that the user can just say yes. Wait for the answers. If the user does not know, recommend one option and say why. Do not decide in silence.

## 2. Agree on a small first change

Suggest one first change: the smallest piece that a real user can try from start to end. "Add an item and see it in the list" is good. "Set up the database" is not: nobody can try it. If the project has no code yet, the setup it needs is part of this change.

Give its name, two or three sentences on what it does, and what it leaves for later. Ask the user if you should write it, and wait for the answer.

Then write `openspec/areas.md`. List the areas that the user or the documents named, each as `planned, no code`. Put the area of the first change first, with the name of the change. Do not add areas of your own.

## 3. Write the change

Use the OpenSpec propose workflow that this project has:
- the skill `openspec-propose` (typed as `/openspec-propose`), or
- the command `/opsx:propose`, in OpenSpec 1.

If it has neither, run `npx openspec new change "<name>"`, then `npx openspec status --change "<name>"`, and follow its next step until all artifacts are complete.

- Write the plan only. Do not build it, also if the workflow offers that.
- Every requirement comes from the user or from the material. What nobody has decided goes under `## Open Questions` in the design or the proposal of the change.
- Write the technical decisions, for example the framework, in the design of the change, not in the requirements.
- If the change starts from a saved idea, link the idea as `openspec/config.yaml` says.
- If Vocabulary is on, agree on the few main words of the product with the user now. It is cheap before there is code. Follow the skill `spectrail-vocabulary` (`.agents/skills/spectrail-vocabulary/SKILL.md`).
- If Designs is on and there are designs, link the screens in the specs of the change with the skill `spectrail-screens` (`.agents/skills/spectrail-screens/SKILL.md`). Do not make designs.

## 4. Check and report

1. Run `npx openspec validate --all --strict`. Fix every problem in the files you wrote, and run it again until they pass.
2. Run `npx spectrail check`. Fix the errors and warnings about the files you wrote. In a new project, these can stay: `no dictionary at ...`, `no screens are exported`, and `has no spec`. Do not make a dictionary or a design only to remove them.
3. Tell the user:
   - which files you wrote, and the questions that are still open;
   - that the Specs pages stay empty until the first change is built and archived, and that this is normal. With the progress board, the change is a card in **Todo**: `npx spectrail dev` shows it;
   - what to do next: read the change, ask the AI to build it, and archive it when it works. Its requirements then become the first specs;
   - that "Continue our specs with Spectrail" plans the next area after that, also in a new chat.
