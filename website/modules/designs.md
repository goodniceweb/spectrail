---
title: Designs next to specs
description: Show your pen.dev screens beside the requirements they belong to, and find the gaps.
---

# Designs next to specs

Draw your screens in [pen.dev](https://pen.dev), a design tool that your AI can use too. This
module puts each screen beside the requirement it belongs to.

## What you get

- **The screen inside the spec page**, under its requirement. This needs the
  [Readable specs](/modules/readable-specs) module.
- **A page with all screens**, called **Design screens**.
- **The gaps.** The same page lists the screens with no spec, and the UI requirements with no design.

## Add it

```sh
npx spectrail add pen
```

New project? Use `npx spectrail init` and choose **Designs next to specs**.

You need a pen.dev account, and a key so that Spectrail can export your screens:
[get a pen.dev key](/quick-start#get-a-pen-dev-key). Without a key, everything else still works.

## Use it

Your AI links the screens for you. A link is a comment under the requirement, and you do not
see it on the page:

```markdown
### Requirement: Show open items first

The list screen SHALL show the open items above the done items.

<!-- screen: design/app.pen#rBkgX -->
```

If a requirement needs no screen, the comment is `<!-- screen: none -->`. Then it is not
listed as a gap.

Spectrail shows a frame as a screen if it is at the top level of the file, is not a component,
and is at least 320 pixels wide.

## Settings

You can change these in `spectrail.config.mjs`.

| Setting | What it does |
|---|---|
| `uiSpecs` | Which specs are about screens, for example `['mobile/ui/**']`. Only these can have a design gap. |
| `files` | Which `.pen` files to use. The default is all of them, except `.lib.pen` libraries. |
| `minWidth` | The smallest width of a screen. The default is `320`. |
| `include` | More frames to show, by their id. |
| `strict` | With `true`, a missing key or a design gap stops `build` and `check`. Useful in CI. |

Does the install stop at `sharp`? See
[how to fix it](/quick-start#if-the-install-fails-at-sharp).
