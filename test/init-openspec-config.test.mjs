// The merge of the module rules into openspec/config.yaml. The file belongs to the user.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parse } from 'yaml';
import { mergeOpenspecConfig } from '../packages/spectrail/src/openspec-config.mjs';

/** @type {any} */
const AI = {
  rules: { specs: ['Describe {{WHAT}}.'], design: ['Name the screens.'] },
  guidance: { apply: ['Tick each task.'] },
  vars: { WHAT: 'the product' },
};
const RULE = 'Describe the product.';
/** @type {any} */
const ALL = {
  rules: { specs: [RULE], design: ['Name the screens.'] },
  operations: { apply: { guidance: ['Tick each task.'] } },
};
const merge = (text, ais = [AI]) => mergeOpenspecConfig(text, ais);
const lines = (...list) => `${list.join('\n')}\n`;

// The text stays, and `manual` is the YAML that the user can paste.
function assertManual(text, wanted = ALL, ais = [AI]) {
  const result = merge(text, ais);
  assert.equal(result.text, text);
  assert.deepEqual(result.added, []);
  assert.deepEqual(parse(result.manual), wanted);
}

const USER = lines(
  '# My project.',
  'schema: spec-driven # the default',
  '',
  '# Read by each artifact.',
  'context: |',
  '  A game server.',
  '  # not a comment',
  '',
  '# Own rules.',
  'rules:',
  '  # short proposals',
  '  proposal:',
  '    - Keep it short # really',
  '',
  '# The end.',
);

test('keeps every comment and the context block of the user', () => {
  const { text, manual } = merge(USER);
  assert.equal(manual, null);
  for (const line of USER.split('\n')) assert.ok(text.split('\n').includes(line), `lost: ${line}`);
  assert.equal(parse(text).context, parse(USER).context);
  assert.deepEqual(parse(text).rules, { proposal: ['Keep it short'], ...ALL.rules });
});

test('adds to an existing list and does not reorder it', () => {
  const before = lines('rules:', '  specs:', '    - Zeta', '    - Alpha', 'schema: spec-driven');
  const { text, added } = merge(before);
  assert.deepEqual(parse(text).rules.specs, ['Zeta', 'Alpha', RULE]);
  assert.deepEqual(Object.keys(parse(text)), ['rules', 'schema', 'operations']);
  assert.deepEqual(added, [
    `rules.specs: ${RULE}`,
    'rules.design: Name the screens.',
    'operations.apply.guidance: Tick each task.',
  ]);
});

test('adds only the rules that are missing', () => {
  const before = lines('rules:', '  specs:', `    - ${RULE}`);
  assert.deepEqual(merge(before).added, ['rules.design: Name the screens.', 'operations.apply.guidance: Tick each task.']);
});

test('puts guidance under operations.apply.guidance', () => {
  const before = lines('operations:', '  archive:', '    guidance:', '      - Summarize.');
  assert.deepEqual(parse(merge(before).text).operations, {
    archive: { guidance: ['Summarize.'] },
    apply: { guidance: ['Tick each task.'] },
  });
});

test('a second merge returns the same text, byte for byte, and added is []', () => {
  for (const before of [USER, '', USER.replaceAll('\n', '\r\n')]) {
    const first = merge(before).text;
    assert.deepEqual(merge(first), { text: first, added: [], manual: null });
  }
});

test('two ais with the same rule add it once', () => {
  const { added } = merge('', [{ rules: { specs: ['A', 'A'] } }, { rules: { specs: ['A', 'B'] } }]);
  assert.deepEqual(added, ['rules.specs: A', 'rules.specs: B']);
});

test('the vars: an empty value is valid, and `$` stays as it is', () => {
  const ai = { rules: { specs: ['{{PREFIX}}a.pen {{MONEY}}'] }, vars: { PREFIX: '', MONEY: '$&' } };
  assert.deepEqual(merge('', [ai]).added, ['rules.specs: a.pen $&']);
});

test('no ais, or an ai with no rules: nothing changes', () => {
  assert.deepEqual(merge('a:  1\n', [{}]), { text: 'a:  1\n', added: [], manual: null });
  assert.deepEqual(merge('', []), { text: '', added: [], manual: null });
});

test('rules: with no value (null) becomes a map', () => {
  for (const before of [
    lines('schema: spec-driven', 'rules: # mine'),
    lines('rules:', '  # mine', 'operations:', '  apply:'),
    lines('rules:', '  specs: # mine', 'operations:'),
    lines('rules: # mine', 'operations:', '  apply:', '    guidance: []'),
  ]) {
    const { text, manual } = merge(before);
    assert.equal(manual, null, before);
    assert.match(text, /# mine/);
    assert.deepEqual(parse(text).rules, ALL.rules);
    assert.deepEqual(parse(text).operations, ALL.operations);
  }
});

test('a config with no settings gets the rules and keeps its comments', () => {
  for (const before of ['', '# mine\n', '# mine\n\n# more\n', '---\n# mine\n', '# mine']) {
    const { text, manual } = merge(before);
    assert.equal(manual, null, before);
    assert.deepEqual(parse(text), ALL);
    for (const comment of before.match(/#.*/g) || []) assert.ok(text.includes(comment), `lost: ${comment}`);
  }
});

test('keeps the indentation and the list style of the user', () => {
  const flat = lines('rules:', '- x');
  assert.match(merge(lines('other:', '- a', 'tags: [b, c]')).text, /other:\n- a\ntags: \[b, c\]\n.*rules:\n {2}specs:\n {2}- /s);
  assert.match(merge(lines('other:', '    key: 1')).text, /other:\n {4}key: 1\nrules:\n {4}specs:\n {8}- /);
  assertManual(flat);
});

test('Windows line endings stay, with no mixed endings', () => {
  const { text } = merge(USER.replaceAll('\n', '\r\n'));
  assert.equal(text, merge(USER).text.replaceAll('\n', '\r\n'));
});

test('a byte order mark stays', () => {
  assert.ok(merge('\uFEFFschema: spec-driven\n').text.startsWith('\uFEFFschema'));
});

test('invalid YAML: text is unchanged and manual has the rules', () => {
  for (const before of ['rules: [\n', 'a: 1\na: 2\n', 'a: *nowhere\n', 'a: 1\n---\nb: 2\n']) assertManual(before);
});

test('a shape that cannot be extended: text is unchanged and manual has the rules', () => {
  for (const before of [
    'just text\n',
    '- a list\n',
    'rules: some text\n',
    'rules: []\n',
    'rules:\n  design: one rule\n',
    'rules:\n  design:\n    - key: value\n',
    'operations: none\n',
    'operations:\n  apply: none\n',
    'operations:\n  apply:\n    guidance: text\n',
    // An anchor or an alias: an added rule would show up in two places.
    'rules:\n  proposal: &p\n    - x\n  specs: *p\n',
    'rules:\n  specs: &s\n    - x\n',
  ]) assertManual(before);
});

test('manual holds only the rules that are missing', () => {
  const before = lines('rules:', '  specs:', `    - ${RULE}`, '  design: text');
  assertManual(before, { rules: { design: ['Name the screens.'] }, operations: ALL.operations });
});

test('schema other than spec-driven: text is unchanged and manual has the rules', () => {
  assertManual('schema: my-flow\n');
  assertManual(lines('schema: my-flow', 'rules:', '  specs:', `    - ${RULE}`), {
    rules: { design: ['Name the screens.'] },
    operations: ALL.operations,
  });
});

test('a custom schema with all the rules: no manual', () => {
  const before = merge('').text + 'schema: my-flow\n';
  assert.deepEqual(merge(before), { text: before, added: [], manual: null });
});

// Short rules for the layout tests.
const ABC = { rules: { specs: ['A'], design: ['B'] }, guidance: { apply: ['C'] } };

// Each case shows the inserted text between « and ». Without it we have the input,
// byte for byte; with it we have the output.
const INSERTS = {
  'folded text, multi-line strings, aligned comments, blank lines, numbers, 4 spaces': `schema: spec-driven     # aligned
mask: 0x1F              # comments
big:  1e3
context: >
    A folded
    text.

note: "two
    lines"

rules:
    specs:
        - x     # c«
        - A»
    design:
        - y«
        - B»

# Next section
tags: [a,
  b]«
operations:
    apply:
        guidance:
            - C»
`,
  'lists at the indentation of their key, comments at column 0 and after the last item': `rules:
  specs:
  - x«
  - A»
# about design
  design:
  - y«
  - B»
    # after the last item
operations:
  apply:
    guidance:
    - z«
    - C»
# the end
`,
  'flow lists, also over several lines': `rules:
  specs: [
      x,     # one
      y«, "A"»,   # two
  ]
  design: [«"B"»]
operations: {apply: {guidance: [z«, "C"»]}}
`,
  'a block scalar that looks like a list': `context: |
  Conventions:
  - small commits
rules:
  specs:
    - x«
    - A
  design:
    - B
operations:
  apply:
    guidance:
      - C»
`,
  'a new key in a nested map, and no newline at the end': `operations:
  archive:
    guidance:
      - z«
  apply:
    guidance:
      - C
rules:
  specs:
    - A
  design:
    - B»`,
  'a list, its map and the file end at the same place': `rules:
  specs:
    - |
      a long
      rule«
    - A
  design:
    - B
operations:
  apply:
    guidance:
      - C»
`,
  'a key with no value, a byte order mark and a document end': `\uFEFFrules: # mine«
  specs:
    - A
  design:
    - B»
schema: spec-driven«
operations:
  apply:
    guidance:
      - C»
...
`,
};

for (const [name, marked] of Object.entries(INSERTS)) {
  test(`only inserts text: ${name}`, () => {
    for (const eol of ['\n', '\r\n']) {
      const source = marked.replaceAll('\n', eol);
      const input = source.replace(/«[^»]*»/g, '');
      const { text, manual } = merge(input, [ABC]);
      assert.equal(manual, null);
      assert.equal(text, source.replace(/[«»]/g, ''));
    }
  });
}

test('new lines take the line ending of the line before them', () => {
  const { text } = merge('a: 1\r\nrules:\n  specs:\n    - x\n', [{ rules: { specs: ['A'] } }]);
  assert.equal(text, 'a: 1\r\nrules:\n  specs:\n    - x\n    - A\n');
});

test('a shape that is hard to splice: text is unchanged and manual has the rules', () => {
  for (const before of [
    '{}\n',
    '{schema: spec-driven}\n',
    '~ # mine\n',
    'rules: {}\n',
    'rules: ~\n',
    'rules: {specs: [x]}\n',
    'rules:\n  specs: null\n',
    // An insert would cut the empty lines that `|+` keeps: the last check finds it.
    'context: |+\n  x\n\n',
  ]) assertManual(before);
});

test('anchors and aliases with all the rules: nothing to do', () => {
  for (const before of [
    lines('rules:', '  specs: &s', '    - A', '  design: &d [B]', 'operations:', '  apply:', '    guidance: [C]', 'x: [*s, *d]'),
    lines('shared: &all [A, B, C]', 'rules:', '  specs: *all', '  design: *all', 'operations:', '  apply:', '    guidance: *all'),
    lines('base: &r', '  specs: [A]', '  design: [B]', 'rules: *r', 'operations: &o', '  apply:', '    guidance: [C]'),
  ]) assert.deepEqual(merge(before, [ABC]), { text: before, added: [], manual: null });
});

test('a list that an alias shares with another key: manual, nothing is added to it', () => {
  const before = lines('rules:', '  proposal: &p', '    - x', '  specs: *p', '  design: [B]');
  assertManual(before, { rules: { specs: ['A'] }, operations: { apply: { guidance: ['C'] } } }, [ABC]);
});

test('an anchor that is not on the way to a new rule does not stop the edit', () => {
  const before = lines('shared: &s [A]', 'rules:', '  specs: *s', '  design:', '    - x');
  const { text, added } = merge(before, [{ rules: { specs: ['A'], design: ['B'] } }]);
  assert.equal(text, `${before}    - B\n`);
  assert.deepEqual(added, ['rules.design: B']);
});

test('an anchor or a tag on a key of the user: no error', () => {
  // The position of such a key is after its value starts, or close to it.
  for (const before of ['&k tags:\n- x\n', '!!str tags:\n  - x\n', '? tags\n:\n - x\n', '&k tags:\n  a: 1\n', '? tags\n:\n a: 1\n']) {
    const { text, manual } = merge(before);
    assert.deepEqual(parse(manual ?? text).rules, ALL.rules, before);
  }
});
