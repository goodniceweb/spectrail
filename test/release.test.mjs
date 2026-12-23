// The publish step of the Release workflow, with a fake `npm` first on the PATH.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, readFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { folder } from './helpers/init-project.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const { version } = JSON.parse(readFileSync(join(ROOT, 'packages/spectrail/package.json'), 'utf8'));
const ALL = ['core', 'kanban', 'pen', 'reader', 'vocabulary', 'spectrail'].map((name) => `packages/${name}`);

// `npm view <name>@<version>` runs $VIEW, and `npm publish` adds its arguments to a file.
const NPM = `#!/bin/sh
if [ "$1" = view ]; then
  eval "$VIEW"
elif [ "$1" = publish ]; then
  echo "$*" >> "$CALLS"
  case "$*" in *"$BROKEN"*) echo 'npm error code E403' >&2; exit 1;; esac
else exit 64; fi
`;
const MISSING = "echo 'npm error code E404' >&2; exit 1";

/** publish(t, view, broken) -> the exit code, the output, and the published folders.
 * @param {any} t @param {string} view @param {string} [broken] */
function publish(t, view, broken = 'nothing') {
  const bin = folder(t, { npm: NPM });
  chmodSync(join(bin, 'npm'), 0o755);
  const calls = join(bin, 'calls');
  const result = spawnSync('bash', [join(ROOT, 'scripts/publish.sh')], {
    encoding: 'utf8', env: { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH}`, VIEW: view, BROKEN: broken, CALLS: calls },
  });
  const lines = existsSync(calls) ? readFileSync(calls, 'utf8').trim().split('\n') : [];
  for (const line of lines) assert.match(line, /^publish --workspace \S+ --provenance --access public$/);
  return { code: result.status, text: result.stdout + result.stderr, published: lines.map((line) => line.split(' ')[2]) };
}

const options = { skip: process.platform === 'win32' };

test('release: nothing is on npm: all packages are published, spectrail last', options, (t) => {
  const { code, text, published } = publish(t, MISSING);
  assert.equal(code, 0, text);
  assert.deepEqual(published, ALL);
});

test('release: a rerun skips the versions that are on npm', options, (t) => {
  const view = `case "$2" in @spectrail/core@${version}|@spectrail/pen@${version}) echo ${version};; *) ${MISSING};; esac`;
  const { code, text, published } = publish(t, view);
  assert.equal(code, 0, text);
  assert.deepEqual(published, ALL.filter((dir) => !/core|pen/.test(dir)));
  assert.match(text, new RegExp(`@spectrail/core@${version} is on npm already`));
  assert.deepEqual(publish(t, `echo ${version}`), { ...publish(t, `echo ${version}`), code: 0, published: [] });
});

test('release: an older npm gives no output and no error for a version that is missing', options, (t) => {
  assert.deepEqual(publish(t, 'exit 0').published, ALL);
});

test('release: a failed publish fails the job, and spectrail is not published', options, (t) => {
  const { code, published } = publish(t, MISSING, 'packages/pen');
  assert.notEqual(code, 0);
  assert.deepEqual(published, ALL.slice(0, 3));
});

test('release: a lookup that fails for another reason, or gives another answer, fails the job', options, (t) => {
  for (const view of ["echo 'npm error code ETIMEDOUT' >&2; exit 1", "echo 'npm error code E500' >&2; exit 1", 'exit 1', 'echo 9.9.9']) {
    const { code, text, published } = publish(t, view);
    assert.notEqual(code, 0, view);
    assert.deepEqual(published, [], view);
    assert.match(text, /Cannot find out/);
  }
});

test('release: the workflow uses the script', () => {
  const workflow = readFileSync(join(ROOT, '.github/workflows/release.yml'), 'utf8');
  assert.match(workflow, /run: bash scripts\/publish\.sh/);
  assert.doesNotMatch(workflow, /npm publish/);
});
