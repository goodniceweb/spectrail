// The AI half of each module: the `ai` field of the plugins, and the skill files.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { parseSpec } from '../packages/core/src/index.mjs';
import { kanban } from '../packages/kanban/src/index.mjs';
import { pen, SCREEN_COMMENT } from '../packages/pen/src/index.mjs';
import { reader } from '../packages/reader/src/index.mjs';
import { parseDictionary } from '../packages/vocabulary/src/dictionary.mjs';
import { vocabulary } from '../packages/vocabulary/src/index.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const run = promisify(execFile);

// The package folder of each skill. `spectrail-first-specs` belongs to no plugin.
const SKILLS = {
  'spectrail-first-specs': 'spectrail',
  'spectrail-screens': 'pen',
  'spectrail-idea': 'kanban',
  'spectrail-vocabulary': 'vocabulary',
};
const PLUGINS = { reader, pen, kanban, vocabulary };

const skillDir = (name) => join(ROOT, 'packages', SKILLS[name], 'skills', name);
const skillText = (name) => readFileSync(join(skillDir(name), 'SKILL.md'), 'utf8');

// fill(text, vars) replaces each `{{NAME}}`, as `spectrail init` does.
const fill = (text, vars = {}) => Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{{${k}}}`, v), text);
const filledRules = ({ rules, vars }) =>
  Object.fromEntries(Object.entries(rules).map(([k, list]) => [k, list.map((r) => fill(r, vars))]));
// fenced(text, lang) -> the content of each code block of that language.
const fenced = (text, lang) => [...text.matchAll(new RegExp(`^( *)\`\`\`${lang}\\n([\\s\\S]*?)^\\1\`\`\``, 'gm'))]
  .map((m) => m[2].replace(new RegExp(`^${m[1]}`, 'gm'), ''));

test('each plugin has the rules and the guidance of its module', () => {
  assert.deepEqual(reader().ai.rules, {
    specs: [
      'Describe what the product does, not how the code does it.',
      'Write every scenario so that a test can check it.',
      'If the behavior is not defined, ask the user or list it under "## Open Questions" in the main spec. Never invent behavior.',
    ],
  });
  assert.deepEqual(filledRules(pen().ai), {
    specs: ['Under the text of each requirement about a screen, name its pen.dev screen on its own line: `<!-- screen: design/file.pen#id -->`. If it needs no screen, write `<!-- screen: none -->`.'],
    design: ['Name the pen.dev screens that the change follows. If a needed screen does not exist, say so.'],
  });
  assert.deepEqual(filledRules(kanban().ai), {
    proposal: ['If the change starts from a file in `openspec/ideas/`, add `change: <change-name>` to the frontmatter of that file.'],
  });
  assert.deepEqual(kanban().ai.guidance, {
    apply: ['Mark a task `- [x]` in tasks.md as soon as it is done. The progress board reads these marks.'],
  });
  const terms = 'Use the approved terms of `openspec/dictionary.md` and never a banned synonym.';
  assert.deepEqual(filledRules(vocabulary().ai), {
    proposal: [terms],
    specs: [terms, 'If the change brings a new concept, agree on one term with the user and add it to `openspec/dictionary.md`.'],
    design: [terms],
    tasks: [terms],
  });
});

test('the vars follow the plugin options', () => {
  assert.equal(pen({ designDir: './web/design/' }).ai.vars.DESIGN_DIR, 'web/design');
  assert.equal(kanban({ ideasDir: './docs/ideas/' }).ai.vars.IDEAS_DIR, 'docs/ideas');
  assert.equal(vocabulary({ file: './docs/terms.md' }).ai.vars.DICTIONARY, 'docs/terms.md');
});

test('designDir ".": the rule and the skill show a .pen path with no folder', () => {
  for (const designDir of ['.', './']) {
    const { ai } = pen({ designDir });
    assert.match(filledRules(ai).specs[0], /`<!-- screen: file\.pen#id -->`/);
    const skill = fill(skillText('spectrail-screens'), ai.vars);
    assert.match(skill, /<!-- screen: app\.pen#rBkgX -->/);
    assert.doesNotMatch(skill, /\.\/app\.pen/);
  }
});

test('each plugin lists its skill folders as absolute paths', () => {
  for (const [name, make] of Object.entries(PLUGINS)) {
    const dirs = make().ai.skills || [];
    const wanted = Object.keys(SKILLS).filter((s) => SKILLS[s] === name);
    assert.deepEqual(dirs.map((d) => basename(d)), wanted);
    for (const d of dirs) assert.ok(isAbsolute(d) && existsSync(join(d, 'SKILL.md')), d);
  }
});

for (const name of Object.keys(SKILLS)) {
  test(`${name}: the frontmatter and the length are right`, () => {
    const text = skillText(name);
    const front = text.match(/^---\n([\s\S]*?)\n---\n/)?.[1] || '';
    assert.equal(front.match(/^name: (.+)$/m)?.[1], name);
    assert.match(front, /^description: "?Use when /m);
    assert.ok(text.trimEnd().split('\n').length < 120);
  });
}

test('no {{ is left after the vars', () => {
  for (const make of Object.values(PLUGINS)) {
    const { ai } = make();
    const texts = [...Object.values(ai.rules || {}), ...Object.values(ai.guidance || {})].flat();
    for (const dir of ai.skills || []) {
      for (const f of readdirSync(dir)) texts.push(readFileSync(join(dir, f), 'utf8'));
    }
    for (const t of texts) assert.doesNotMatch(fill(t, ai.vars), /\{\{/);
  }
  // No plugin gives vars for this skill.
  for (const f of readdirSync(skillDir('spectrail-first-specs'))) {
    assert.doesNotMatch(readFileSync(join(skillDir('spectrail-first-specs'), f), 'utf8'), /\{\{/);
  }
});

test('the steps of spectrail-idea are the steps of commands/idea.md', () => {
  const steps = (text) => text.slice(text.indexOf('**Do not:**'));
  const command = readFileSync(join(ROOT, 'packages/kanban/commands/idea.md'), 'utf8');
  assert.ok(command.includes('**Do not:**'));
  assert.equal(steps(skillText('spectrail-idea')), steps(command));
  assert.doesNotMatch(skillText('spectrail-idea'), /\$ARGUMENTS/);
});

test('spectrail-first-specs names each of its other files, and no file that is missing', () => {
  const files = readdirSync(skillDir('spectrail-first-specs')).filter((f) => f !== 'SKILL.md').sort();
  assert.deepEqual(files, ['existing-product.md', 'new-product.md']);
  const named = [...skillText('spectrail-first-specs').matchAll(/Read `([\w-]+\.md)` in the folder of this skill/g)].map((m) => m[1]);
  assert.deepEqual(named.sort(), files);
});

test('the example spec of spectrail-first-specs has the form that the parser reads', () => {
  const [example] = fenced(readFileSync(join(skillDir('spectrail-first-specs'), 'existing-product.md'), 'utf8'), 'markdown');
  const spec = parseSpec(example);
  assert.ok(spec.purpose.length >= 50, 'openspec validate --strict wants 50 characters');
  assert.ok(spec.requirements.length >= 1);
  for (const r of spec.requirements) {
    assert.match(r.lines.join('\n'), /\b(SHALL|MUST)\b/);
    assert.ok(r.scenarios.length >= 1);
  }
});

test('the example of spectrail-screens has its comment where the plugin reads it', () => {
  const { ai } = pen();
  const [example] = fenced(fill(skillText('spectrail-screens'), ai.vars), 'markdown');
  const [req] = parseSpec(example).requirements;
  assert.deepEqual(req.lines.map((l) => l.match(SCREEN_COMMENT)?.[1]).filter(Boolean), ['design/app.pen#rBkgX']);
  assert.equal(req.scenarios.length, 1);
});

test('the examples of spectrail-vocabulary give the bans that the text promises', () => {
  const [entry, table] = fenced(skillText('spectrail-vocabulary'), 'markdown').map(parseDictionary);
  assert.deepEqual(entry.rules.map((r) => [r.word, r.contextual, r.instead]), [['slot', true, ['seat']]]);
  assert.deepEqual(table.rules.map((r) => [r.word, r.contextual, r.instead]), [
    ['member', false, ['player']], ['participant', false, ['player']],
  ]);
});

test('no dictionary: the page has the sentence for the AI, and the skill knows it', () => {
  const root = join(ROOT, 'no-such-folder');
  const plugin = vocabulary();
  const ctx = { root, config: { openspecDir: join(root, 'openspec') }, data: { vocabulary: { dict: null } } };
  const [{ content }] = plugin.pages(ctx);
  assert.match(content, /No dictionary at `openspec\/dictionary\.md` yet\.\n\nAsk your AI: "Start our dictionary with Spectrail"\n/);
  assert.doesNotMatch(content, /option/);
  assert.match(skillText('spectrail-vocabulary'), /^description: .*wants to start .*dictionary/m);
});

test('npm pack puts each skill in its package', { timeout: 120_000 }, async () => {
  await Promise.all(Object.entries(SKILLS).map(async ([name, pkg]) => {
    const { stdout } = await run('npm', ['pack', '--dry-run', '--json'], { cwd: join(ROOT, 'packages', pkg) });
    const files = JSON.parse(stdout)[0].files.map((f) => f.path);
    for (const f of readdirSync(skillDir(name))) {
      assert.ok(files.includes(`skills/${name}/${f}`), `${pkg}: ${files.join(', ')}`);
    }
  }));
});
