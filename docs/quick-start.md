# Quick start

## Why

[OpenSpec](https://github.com/Fission-AI/OpenSpec) keeps what your product should do in
files. Spectrail makes these files useful: a website on your computer to read them, and
instructions for your AI to write them well. It comes in modules. You add only what you need.

It works for greenfield projects (a new product, even an empty folder) and for brownfield
projects (a product that has code already). The setup and the commands are the same.

## What you need

- [Node](https://nodejs.org/) 22.20 or newer. Run `node -v` to see your version.
- A project, new or old. An empty folder is fine.
- An AI coding tool, for example Claude Code.
- A [pen.dev](https://pen.dev) account, only if you want designs.

## Set it up

In your project folder, run:

```sh
npx spectrail init
```

It asks what to add and which AI tool you use:

```
$ npx spectrail init

Spectrail adds optional modules to OpenSpec, a way to write down what your
product should do before your AI builds it.

What would you like to add?   (space to select, enter to continue)

 [x] Readable specs
     Browse your specs as a website instead of opening Markdown files one
     by one. Every requirement gets its own link you can share.

 [x] Designs next to specs            found: design/current.pen
     Draw screens in pen.dev, a design tool your AI can use too. Each screen
     appears beside the requirement it belongs to, and you see which screens
     have no spec and which UI requirements have no design.
     Needs a pen.dev account.

 [x] Progress board
     See every idea and change as a card, from "exploring" to "done". Cards
     move by themselves as your AI finishes tasks. You never update it.

 [ ] Shared vocabulary
     Agree on one word for each thing: always "player", never "user" or
     "member". You and your AI stop talking past each other, and Spectrail
     flags the words you ruled out. The idea comes from Domain-Driven Design.

Which AI tool do you use?     Claude Code

These files will be added or changed:
  + package.json                     (your project has none at the root)
  + spectrail.config.mjs
  + openspec/config.yaml             rules for your AI, yours to edit
  + .agents/skills/, .claude/skills/ instructions for your AI
  ~ .gitignore
Continue? (Y/n)
```

Your list of files can be different. It depends on what your project has already.
Nothing changes until you say yes, and `init` never commits. If your project has no
OpenSpec yet, `init` sets it up too.

Every AI tool that OpenSpec supports gets the rules. Spectrail also writes skills (more
instructions for your AI) for Claude Code and for the shared `.agents/skills/` folder.
If your tool cannot use them, `init` tells you.

With pnpm 11 or 12, `init` can stop at `ERR_PNPM_IGNORED_BUILDS`: run `pnpm approve-builds`,
allow `esbuild` (with designs, also `sharp` and `protobufjs`), and run `npx spectrail init` again.

If you chose designs and have no `.pen` file yet, save your designs in `design/`.

At the end, `init` prints two next steps. They are the next two sections.

## Let your AI write the first specs

A spec is a file that says what one part of your product does. It is a list of
requirements. Tell your AI:

```
Draft our first specs with Spectrail
```

The AI looks at your project and sees by itself which of these two it is.

### Brownfield: you have code already

The AI reads what your project has, for example its README and tests. Then it lists the
areas of your product and asks which one to start with. It writes one spec and asks you if
it is right, before it writes the others of that area. The specs say what your product does
today.

You do not have to do the whole product at once. The AI keeps a list of the areas in
`openspec/areas.md`: which ones have specs, and what is left. To go on, today or next month,
tell your AI:

```
Continue our specs with Spectrail
```

### Greenfield: you start something new

There is nothing to describe yet. So the AI asks who the product is for and what it must do
first. If you have notes, documents, or designs, it reads those before it asks. Then it
suggests one small first change, and writes the plan if you agree. It does not build it yet.

Your **Specs** pages stay empty until you build and archive that change. Its requirements
then become your first specs. [Your first change](#your-first-change) shows the steps.

### Then review it

The AI can be wrong, and it does not commit. Where it is not sure, it writes the point
under `## Open Questions`.

## Look at it

```sh
npx spectrail dev
```

Open http://localhost:5174. The home page counts your specs, changes, and tasks. The site
rebuilds when your files change. What else you see depends on your modules:

- **Readable specs:** the **Specs** pages, one for each spec, with a link for each requirement.
- **Designs next to specs:** the **Design screens** page, with all screens, the screens with
  no spec, and the UI requirements with no design. With Readable specs, each screen also
  appears beside its requirement. To see screens, you need a key:
  [get a pen.dev key](#get-a-pendev-key), then run `npx spectrail dev` again.
- **Progress board:** the **Board** page, with the columns Exploring, Todo, In progress,
  Testing, and Done.
- **Shared vocabulary:** the **Vocabulary** page, with your approved words, the words you
  ruled out, and where your OpenSpec files use them. If the page is empty, tell your AI:
  "Start our dictionary with Spectrail".

## Your first change

A change is one piece of work: what you want, how to do it, and a list of tasks.
With the Progress board, you can follow it from start to end.

The slash commands on this page are for Claude Code. In other AI tools they can look different.

1. **Idea.** Tell your AI your idea, and ask it to save it. It becomes a card in
   **Exploring**.
2. **Propose.** Type `/openspec-propose` in your AI tool, and say which idea you mean. The
   AI writes the change. Its card is in **Todo**. Read the change before you go on.
3. **Build.** Ask your AI to build it. The AI ticks each task when it is done. The card
   moves to **In progress**, and then to **Testing** when all tasks are ticked.
4. **Archive.** When you are happy with the result, ask your AI to archive the change.
   The card moves to **Done**, and the new requirements join your specs.

Screen links that you add in a change appear after the change is archived. Until then,
the spec pages and the design pages do not show them.

## Add a module later

```sh
npx spectrail add vocabulary
```

It works like `init`, for one module. The names are:

| Name | Module |
|---|---|
| `reader` | Readable specs |
| `pen` | Designs next to specs |
| `kanban` | Progress board |
| `vocabulary` | Shared vocabulary |

If you changed `spectrail.config.mjs` so much that it is not safe to edit, `add` leaves it
as it is and prints the lines to paste.

## Get newer instructions for your AI

`init` never overwrites a file that is there. To get the skill files of a newer Spectrail,
update the package, delete the skill folder, for example `.agents/skills/spectrail-first-specs/`,
and run `npx spectrail init` again. If you edited the files, save your version first.

## Get a pen.dev key

You need this only for Designs next to specs. Spectrail uses the key to export your screens.

1. Create a key at [pen.dev](https://pen.dev): in the organization settings, open
   **Developer Keys**.
2. Set it in the `PEN_CLI_KEY` environment variable:

   ```sh
   export PEN_CLI_KEY=<your key>
   ```

   Or, on macOS, store it in the Keychain. The command asks for the key.

   ```sh
   security add-generic-password -U -a $USER -s pen-cli-key -w
   ```

Do not put the key in a file of your project. Without a key, the site still works: you get
a warning with these steps, and no screens.

## If the install fails at `sharp`

The pen.dev tool uses the package `sharp`. If your computer has the library libvips, `sharp`
tries to build itself from source, and that can fail with `sharp: Attempting to build from source`.
`npx spectrail init` and `add` prevent this. A later `npm install` or `npm ci` can still fail,
also for your teammates and in CI.

Set the environment variable `SHARP_IGNORE_GLOBAL_LIBVIPS=1`, then install again:

- bash or zsh: `export SHARP_IGNORE_GLOBAL_LIBVIPS=1`
- fish: `set -x SHARP_IGNORE_GLOBAL_LIBVIPS 1`
- PowerShell: `$env:SHARP_IGNORE_GLOBAL_LIBVIPS = "1"`
- CI: add it to the environment variables of the job.

## Still on OpenSpec 1?

Spectrail works with OpenSpec 1.14 and newer. This page shows OpenSpec 2. On version 1,
use `/opsx:propose` to propose a change, and `/opsx:idea` to save an idea.
