---
title: Shared vocabulary
description: Agree on one word for each thing, and find the words you ruled out.
---

# Shared vocabulary

You say "player", your AI writes "user", and a teammate says "member". Is that one thing or
three? With this module, you decide on one word and everyone uses it, your AI too.

The idea comes from Domain-Driven Design, where it is called a ubiquitous language.

![The vocabulary page, with the terms, their meanings, and the words not to use](/shots/vocabulary.png)

## What you get

- **A dictionary page** with your words and what they mean.
- **A check** that finds the words you ruled out, in your specs or in the whole project.

## Add it

```sh
npx spectrail add vocabulary
```

New project? Use `npx spectrail init` and choose **Shared vocabulary**.

## Use it

Tell your AI: "Start our dictionary with Spectrail". It writes `openspec/dictionary.md`, and
you can edit it at any time:

```markdown
## Things

- **item** — one entry of a todo list. Do not use: task (for list entries), entry.
- **list** — a named set of items.

| Do not write | Write instead |
|---|---|
| todo, checklist | list |
```

Then look at the **Vocabulary** page, or run the check:

```sh
npx spectrail check
```

Some words are wrong only in one sense. Here, "task" is wrong for an entry of a list, but fine
for a task of a change. Spectrail cannot know which one you mean, so it lists such words for
you to look at, and does not report them as wrong.

## Settings

You can change these in `spectrail.config.mjs`. You do not need any of them to start.

| Setting | What it does |
|---|---|
| `file` | Where the dictionary is. The default is `openspec/dictionary.md`. |
| `level` | With `'error'`, a banned word makes `npx spectrail check` fail. The default is `'warning'`. |
| `rules` | Decide for one word, for example `{ backup: 'off' }`. |
