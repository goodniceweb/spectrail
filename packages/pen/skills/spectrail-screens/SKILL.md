---
name: spectrail-screens
description: Use when an OpenSpec requirement describes a screen and must name its pen.dev design, when a screen id in a .pen file is needed, or when Spectrail reports a missing or wrong screen.
---

Link requirements to their pen.dev screens. Spectrail then shows each screen beside its requirement.

The `.pen` files are in this folder of the project: `{{DESIGN_DIR}}`

**Limits**
- A `.pen` file is encrypted. Read it only with the pen.dev tools. Never read, search, or edit it as a text file.
- Do not change a design, unless the user asks for that.
- Never guess a screen id. Copy it from the output of the pen.dev tools.

## 1. Connect to pen.dev

Look in your tool list for the pen.dev tools. They come from an MCP server, often named `pencil` or `pen`, with tools such as `get_app_state`, `open_document`, and `execute`. If your tool list can be searched, search it.

If there are no such tools, ask the user to open the `.pen` file in pen.dev and to connect pen.dev to this AI tool. Wait for the answer. If the user wants to go on without it, leave the requirements without a screen comment, and say which ones are not linked. Do not write `none` for them.

## 2. Find the screens

1. List the names of the `.pen` files directly in the folder above. Spectrail does not read its subfolders, and it skips the `.lib.pen` files: these are component libraries.
2. Open the file with `open_document`. It takes the absolute path as a `file://` address. `get_app_state` lists the files that are open.
3. List the screens with `execute`. This code only reads:

   ```js
   Get(document, (n, c) => {
     if (c.depth !== 1) return;
     c.skipChildren();
     if (n.type === "frame" && !n.reusable && n.width >= 320 && !n.id.includes(":")) Print(n.id, n.name, n.width);
   });
   ```

   If your version of the tools works in another way, follow its own instructions. You need the id and the name of each top-level frame.

A screen is a top-level frame that is not a reusable component and has a fixed width of at least 320 px. Spectrail exports only these. The `files`, `minWidth`, and `include` options of the pen module in `spectrail.config.mjs` can change that.

If a name does not tell you what a screen shows, look at it: `TakeScreenshot(["<id>"])` in `execute`.

## 3. Write the comment

Put the comment on its own line, under the text of the requirement and before its first `#### Scenario:`. After the first scenario, Spectrail does not see it.

```markdown
### Requirement: Show the cart

The cart screen SHALL show each product with its quantity and its price.

<!-- screen: {{PEN_PREFIX}}app.pen#rBkgX -->

#### Scenario: Two products

- **GIVEN** a cart with two products
- **WHEN** the cart screen opens
- **THEN** it shows both products with their quantities and prices
```

- The path starts at the project root and has no `./` and no spaces. The screen id comes after `#`.
- If a requirement needs more than one screen, write one comment for each.
- If it needs no screen, for example because it is about function only, write `<!-- screen: none -->`.
- If it needs a screen that does not exist, write no comment, and tell the user which design is missing.
- If the design and the requirement disagree, do not change either. Tell the user.

Spectrail reads the comments in `openspec/specs/`. A comment in the specs of a change shows up after the change is archived.

## 4. Check

Run `npx spectrail check` in the project root.

- `names ..., but the export has no such screen`: the path or the id is wrong. Correct it.
- `is a UI requirement with no screen`: add a comment as in step 3, or tell the user that the design is missing.
- `has no spec`: no requirement names this screen. Link it if a requirement describes it; if not, leave it.
- A warning that the screens are not exported: Spectrail needs a pen.dev key or the pen CLI. Give the user the steps that the command prints. Until then, wrong ids are not found, so compare your ids with the list of step 2.
