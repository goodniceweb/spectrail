---
title: Progress board
description: See every idea and OpenSpec change as a card that moves by itself.
---

# Progress board

Every idea and every change is a card. You never move the cards: Spectrail reads the task lists
that your AI ticks.

![The board with five columns: Exploring, Todo, In progress, Testing, and Done](/shots/board.png)

## Where a card is

| Column | What is in it |
|---|---|
| Exploring | Ideas that are not a change yet |
| Todo | Changes with no finished task |
| In progress | Changes with some finished tasks |
| Testing | Changes with all tasks finished. It is your turn to try them. |
| Done | Changes that you archived |

Open a card to read the files of the idea or the change.

## Add it

```sh
npx spectrail add kanban
```

New project? Use `npx spectrail init` and choose **Progress board**.

## Use it

1. Tell your AI your idea, and ask it to save it. The card appears in **Exploring**.
2. Run `npx spectrail dev` and open **Board**.

The quick start follows [one change from the first idea to Done](/quick-start#your-first-change).

## Settings

You can change these in `spectrail.config.mjs`. You do not need any of them to start.

| Setting | What it does |
|---|---|
| `ideasDir` | The folder of your ideas. The default is `openspec/ideas`. |
| `base` | The address of the board. The default is `/board/`. |
