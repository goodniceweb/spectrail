// `spectrail init` and `spectrail add` write spectrail.config.mjs. The file belongs to the user.
import assert from 'node:assert/strict';
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { loadConfig } from '../packages/core/src/config.mjs';
import { addToConfig, renderConfig } from '../packages/spectrail/src/spectrail-config.mjs';

const READER = { name: 'reader', options: {} };
const PEN = { name: 'pen', options: { designDir: 'design' } };
const KANBAN = { name: 'kanban', options: {} };
const lines = (...list) => `${list.join('\n')}\n`;
const config = (modules) => renderConfig({ title: 'my-app', modules });

const folders = [];
after(() => Promise.all(folders.map((dir) => rm(dir, { recursive: true, force: true }))));

// A config file in a temporary folder that can resolve `spectrail`.
async function save(text) {
  const dir = await mkdtemp(join(tmpdir(), 'spectrail-config-'));
  folders.push(dir);
  await symlink(resolve('node_modules'), join(dir, 'node_modules'), 'dir');
  const file = join(dir, 'spectrail.config.mjs');
  await writeFile(file, text);
  return file;
}

// The text stays, and `manual` has the lines to paste.
function assertManual(text, module = KANBAN) {
  const result = addToConfig(text, module);
  assert.equal(result.text, text);
  assert.equal(result.manual, "import { kanban } from 'spectrail';\nkanban()");
}

test('renderConfig: the format', () => {
  assert.equal(config([READER, PEN]), `import { defineConfig, pen, reader } from 'spectrail';

export default defineConfig({
  title: 'my-app',
  plugins: [
    reader(),
    pen({ designDir: 'design' }),
  ],
});
`);
});

test("a title with a quote (Ann's app) gives a config that loads", async () => {
  for (const title of ["Ann's app", 'a \\ b \\', 'two\nlines\r\u2028', '${x} `y` */']) {
    const loaded = await loadConfig(await save(renderConfig({ title, modules: [READER] })));
    assert.equal(loaded.title, title);
    assert.deepEqual(loaded.plugins.map((p) => p.name), ['reader']);
  }
});

test('option values of all types are written as they are', async () => {
  const options = { a: "it's", b: true, c: 2.5, d: ['x\ny', { 'e-f': false, g: {} }], h: [] };
  const text = renderConfig({ title: 't', modules: [{ name: 'reader', options }] });
  assert.ok(text.includes("reader({ a: 'it\\'s', b: true, c: 2.5, d: ['x\\ny', { 'e-f': false, g: {} }], h: [] }),"));
  const source = text.replace('reader(', '(');
  const mod = await import(pathToFileURL(await save(source.replace(/^import.*$/m, 'const defineConfig = (c) => c;'))).href);
  assert.deepEqual(mod.default.plugins[0], options);
});

test('an option with no value is left out', () => {
  const text = config([{ name: 'pen', options: { designDir: null, other: undefined } }]);
  assert.match(text, /^ {4}pen\(\),$/m);
});

test('addToConfig on a rendered config equals renderConfig with the module at the end', async () => {
  const vocabulary = { name: 'vocabulary', options: {} };
  /** @type {[{ name: string, options: object }[], { name: string, options: object }][]} */
  const cases = [[[READER, PEN], KANBAN], [[READER], vocabulary], [[KANBAN], PEN], [[], READER]];
  for (const [before, module] of cases) {
    const result = addToConfig(config(before), module);
    assert.deepEqual(result, { text: config([...before, module]), manual: null });
    const crlf = addToConfig(config(before).replaceAll('\n', '\r\n'), module);
    assert.equal(crlf.text, result.text.replaceAll('\n', '\r\n'));
  }
  const { text } = addToConfig(config([READER]), PEN);
  assert.equal((await loadConfig(await save(text))).plugins.length, 2);
});

// Each case shows the inserted text between « and ». Without it we have the input,
// byte for byte; with it we have the output.
const INSERTS = {
  'options the user added, and comments': `// My config. plugins: [ kanban()
import { defineConfig, «kanban, »reader } from 'spectrail';

const note = 'plugins: [ kanban()';

export default defineConfig({
  title: note, /* kanban() */
  plugins: [
    reader({ include: ['specs/**'] }), // keep [this]
«    kanban(),
»  ],
});
`,
  'no trailing comma': `import { defineConfig, «kanban, »reader } from 'spectrail';
export default defineConfig({
  plugins: [
    reader()«,»
«    kanban(),
»  ],
});
`,
  'no trailing comma, and a comment after the last plugin': `import { defineConfig, «kanban, »reader } from 'spectrail';
export default defineConfig({
  plugins: [
    reader()«,» // the last one
    /* more later */
«    kanban(),
»  ], // end
});
`,
  'an empty list, and another indentation in it': `import { defineConfig«, kanban» } from "spectrail";
export default defineConfig({
  plugins: [
«    kanban(),
»  ],
});
`,
  'an import in the order of the user': `import { reader, pen, defineConfig«, kanban» } from 'spectrail';
export default defineConfig({
  plugins: [
      reader(),
      pen(),
«      kanban(),
»  ],
});
`,
  'an import over several lines': `import {
  defineConfig,
  «kanban,
  »reader,
} from 'spectrail';
export default defineConfig({
  plugins: [
    reader(),
«    kanban(),
»  ],
});
`,
  'the name goes at the end of an import over several lines': `import {
  defineConfig«,
  kanban»,
} from 'spectrail';
export default defineConfig({
  plugins: [
«    kanban(),
»  ],
});
`,
  'the name is in the import already': `import { defineConfig, kanban } from 'spectrail';
export default defineConfig({
  plugins: [
    // kanban(),
«    kanban(),
»  ],
});
`,
};

for (const [name, marked] of Object.entries(INSERTS)) {
  test(`only inserts text: ${name}`, () => {
    for (const eol of ['\n', '\r\n']) {
      const source = marked.replaceAll('\n', eol);
      const result = addToConfig(source.replace(/«[^»]*»/g, ''), KANBAN);
      assert.deepEqual(result, { text: source.replace(/[«»]/g, ''), manual: null });
    }
  });
}

test('a module that is already there: the text does not change', () => {
  for (const before of [
    config([READER, KANBAN]),
    "import { kanban as k } from 'spectrail';\nexport default { plugins: [k ()] };\n",
    "import { kanban } from '@spectrail/kanban';\nexport default { plugins: [...kanban()] };\n",
    "import { preset } from 'spectrail';\nexport default { plugins: preset() };\n",
    "import { preset as all } from 'spectrail';\nexport default { plugins: [\n    all({ pen: false }),\n  ],\n};\n",
  ]) assert.deepEqual(addToConfig(before, KANBAN), { text: before, manual: null });
});

test('a byte order mark stays', () => {
  assert.equal(addToConfig(`\uFEFF${config([READER])}`, KANBAN).text, `\uFEFF${config([READER, KANBAN])}`);
});

test('a method or a function with the name of a module does not switch it on', () => {
  for (const [head, body] of [
    ['', '  hooks: { kanban() {} },'],
    ['function kanban() {}', ''],
    ['const x = { kanban: () => 1 };\nx.kanban();', ''],
    ["import { kanban } from 'x';\nkanban();", ''],
  ]) {
    const text = lines("import { defineConfig } from 'spectrail';", head, 'export default defineConfig({', body,
      '  plugins: [', '  ],', '});');
    const result = addToConfig(text, KANBAN);
    // Where the name is taken, the edit does not parse, and the user gets the lines.
    if (result.manual === null) assert.match(result.text, /^ {4}kanban\(\),$/m, text);
    else assert.equal(result.text, text);
    assert.equal(result.manual === null, !/function|'x'/.test(head), text);
  }
  // The name is imported, and a method has it too.
  const text = lines("import { defineConfig, kanban } from 'spectrail';", 'export default defineConfig({',
    '  hooks: { kanban(ctx) {} },', '  plugins: [', '  ],', '});');
  assert.equal(addToConfig(text, KANBAN).text, text.replace('  ],', '    kanban(),\n  ],'));
});

test('a module that preset() includes: the text does not change, one that is off gives manual', () => {
  const text = lines("import { defineConfig, preset } from 'spectrail';",
    'export default defineConfig({ plugins: preset({ pen: false }) });');
  assert.deepEqual(addToConfig(text, READER), { text, manual: null });
  assert.deepEqual(addToConfig(text, PEN), { text, manual: "import { pen } from 'spectrail';\npen({ designDir: 'design' })" });
});

test('preset(), or plugins in a variable: the text does not change, and manual has the import and the call', () => {
  const head = "import { defineConfig, preset, reader } from 'spectrail';";
  for (const body of [
    'export default defineConfig({\n  plugins: [\n    preset({ kanban: false }),\n  ],\n});',
    'const plugins = [reader()];\nexport default defineConfig({ plugins });',
  ]) assertManual(lines(head, body));
});

test('the manual lines have the options', () => {
  assert.equal(addToConfig('', PEN).manual, "import { pen } from 'spectrail';\npen({ designDir: 'design' })");
});

const IMPORT = "import { defineConfig } from 'spectrail';";
const LIST = 'export default defineConfig({\n  plugins: [\n  ],\n});';

test('an import that is not safe to edit: manual', () => {
  for (const head of [
    "import { defineConfig, reader as r } from 'spectrail';",
    `${IMPORT}\nimport { reader } from 'spectrail';`,
    `${IMPORT}\nimport * as all from "spectrail";`,
    "import * as all from 'spectrail';",
    "import { defineConfig /* mine */ } from 'spectrail';",
    "import {} from 'spectrail';",
    "import { defineConfig } from '@spectrail/core';",
    `// ${IMPORT}`,
    // The name is taken: the edited text does not parse.
    `${IMPORT}\nimport { kanban } from '@spectrail/kanban';`,
    `${IMPORT}\nconst kanban = 1;`,
  ]) assertManual(lines(head, LIST));
});

test('a list that is not safe to edit: manual', () => {
  for (const body of [
    'export default defineConfig({ plugins: [] });',
    'export default defineConfig({\n    plugins: [\n    ],\n});',
    'export default defineConfig({\n  plugins: [\n  ].filter(Boolean),\n});',
    'export default defineConfig({\n  plugins: [\n  ]\n});',
    `const other = {\n  plugins: [\n  ],\n};\n${LIST}`,
    '// plugins: [\nexport default defineConfig({});',
    'const s = `\n  plugins: [\n  ],\n`;\nexport default defineConfig({});',
    // A regular expression or `${}` can hide where a comment or a string ends.
    `const re = /'/;\n${LIST}`,
    `const s = \`\${'\`'}\`;\n${LIST}`,
    // The list is not a direct property of the default export.
    "const o = {\n  plugins: [\n  ],\n};\nexport default defineConfig({\n  'plugins': [reader()],\n});",
    'const vite = {\n  plugins: [\n  ],\n};\nexport default defineConfig({ vite });',
    'export default defineConfig({\n  vite: {\n  plugins: [\n  ],\n  },\n});',
    "export default defineConfig({\n  plugins: [\n  ],\n  'plugins': [],\n});",
    'export default () => ({\n  plugins: [\n  ],\n});',
    'const c = {\n  plugins: [\n  ],\n};\nexport default c;',
    'export default make({\n  plugins: [\n  ],\n});',
    // Not a module.
    `${LIST}\n}`,
  ]) assertManual(lines(IMPORT, body));
});
