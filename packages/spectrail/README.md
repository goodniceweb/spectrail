# spectrail

**Make OpenSpec actually useful, your way.**

Spectrail adds optional modules to [OpenSpec](https://github.com/Fission-AI/OpenSpec), a way to
write down what your product should do before your AI builds it: readable specs, designs next to
specs, a progress board, and a shared vocabulary.

It works for greenfield projects (a new product, even an empty folder) and for brownfield
projects (a product that has code already).

In your project folder, run:

```sh
npx spectrail init
```

It asks what to add, and sets up the website and the instructions for your AI. To add a module
later (`reader`, `pen`, `kanban`, or `vocabulary`):

```sh
npx spectrail add <module>
```

Website and guides: [tryspectrail.com](https://tryspectrail.com). New here? Follow the
[quick start](https://tryspectrail.com/quick-start).

## Set up by hand

This way gives you the pages, but not the instructions for your AI. `npx spectrail init` gives both.

```sh
npm i -D spectrail @fission-ai/openspec
```

```js
// spectrail.config.mjs
import { defineConfig, preset } from 'spectrail';

export default defineConfig({
  title: 'My specs',
  plugins: preset({ pen: false }),
});
```

```sh
npx spectrail dev     # serve the site on port 5174
npx spectrail build   # write the static site to .spectrail/dist/
npx spectrail check   # run the plugin checks, for CI
```

`preset(options)` gives all plugins. Give the options of one plugin under its name,
or `false` to leave it out. The full guide is in the [repository README](https://github.com/goodniceweb/spectrail#readme).
