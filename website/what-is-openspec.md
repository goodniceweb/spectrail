---
title: New to OpenSpec?
description: What OpenSpec is, the problem it solves, and what Spectrail adds to it.
---

# New to OpenSpec?

## The problem

You ask an AI to build something. It does not know what you decided last week, so it guesses.
Sometimes it guesses well. Sometimes it breaks a rule that you explained in another chat, and
that chat is gone.

## What OpenSpec does

[OpenSpec](https://github.com/Fission-AI/OpenSpec) is a free tool that keeps those decisions in
your project, as text files. Your AI reads them before it builds. You use two kinds of files:

- A **spec** says what one part of your product does today. It is a list of requirements.
- A **change** is one piece of new work: why you want it, what will be different, and a list
  of tasks. When the work is done, its requirements join the specs.

This is a requirement from the spec of a todo app:

```markdown
### Requirement: Add an item

The app SHALL add an item with the text that the user types. The text SHALL NOT be empty.

#### Scenario: Refuse an empty item

- **GIVEN** an empty list
- **WHEN** the user adds an item with no text
- **THEN** the list stays empty
```

You do not have to write this by hand. You say what you want, your AI writes it, and you check
that it is right.

## What Spectrail adds

After a while you have many of these files, and they get hard to use. Spectrail adds what is
missing, and you pick only the parts you want:

| Your question | Module |
|---|---|
| Where can I read all this? | [Readable specs](/modules/readable-specs) |
| What should this screen look like? | [Designs next to specs](/modules/designs) |
| What is my AI working on, and what is done? | [Progress board](/modules/progress-board) |
| Why do we have three words for the same thing? | [Shared vocabulary](/modules/shared-vocabulary) |

It fits greenfield and brownfield projects. In a new product, you start with a change. In a
product that has code already, your AI first writes down what it does today, one area at a time.

You do not need to set up OpenSpec first. `npx spectrail init` does it for you if your project
does not have it.

Next: the [quick start](/quick-start).
