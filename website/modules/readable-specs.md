---
title: Readable specs
description: Browse your OpenSpec specs as a website, with a link for each requirement.
---

# Readable specs

Your specs are Markdown files in many folders. This module shows them as a website, one page
for each spec.

![The page of the spec todo/items, with the list of all specs on the right](/shots/spec.png)

## What you get

- **A page for each spec**, with the same text as the file.
- **A link for each requirement.** Send it to a person, or paste it into a chat with your AI.
- **All specs in one list** on the right. The spec you are reading also lists its requirements.
- **Search**, with <kbd>⌘</kbd> <kbd>K</kbd> or <kbd>Ctrl</kbd> <kbd>K</kbd>.

## Add it

```sh
npx spectrail add reader
```

New project? Use `npx spectrail init` and choose **Readable specs**.

## Use it

1. Run `npx spectrail dev`.
2. Open http://localhost:5174 and choose **Specs**.

No specs yet? Tell your AI: "Draft our first specs with Spectrail". It works in a
[greenfield or a brownfield project](/quick-start#let-your-ai-write-the-first-specs).

## Settings

You can change these in `spectrail.config.mjs`. You do not need any of them to start.

| Setting | What it does |
|---|---|
| `base` | The address of the spec pages. The default is `/specs/`. |
| `coverage` | A function that shows the tests of each scenario under it. |
