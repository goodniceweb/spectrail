# @spectrail/pen

A spectrail plugin: the pen.dev screens inside the spec pages, and the gaps between screens and specs.

```sh
npm i -D @spectrail/pen @pen.dev/cli
```

If the install fails at `sharp`, see [the quick start](https://github.com/goodniceweb/spectrail/blob/main/docs/quick-start.md#if-the-install-fails-at-sharp).

A requirement names its screens with an HTML comment under the requirement text:

```markdown
<!-- screen: design/app.pen#rBkgX -->
```

If a UI requirement needs no screen, write `<!-- screen: none -->`.

Options: `designDir`, `uiSpecs`, `files`, `minWidth`, `include`, `strict`, `base`, and `cli`.
The pen CLI needs a key. The plugin reads `PEN_CLI_KEY`. On macOS, it uses the Keychain
entry `pen-cli-key` if the variable is not set. The key goes only into the env of the pen process.
Without a key, you get a warning with the steps to get one, and the screens of the earlier
export stay. With `strict: true`, `build` and `check` fail; `dev` prints the error and continues.

Guide: [tryspectrail.com/modules/designs](https://tryspectrail.com/modules/designs). All options and the plugin API are in the
[repository README](https://github.com/goodniceweb/spectrail#readme).
