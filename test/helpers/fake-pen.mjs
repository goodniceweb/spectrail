// A fake pen CLI for the tests. The script goes to a temporary folder at run time.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// fakePen(statusCode) -> the path of a script that exits with `statusCode` on `status`.
// Every other command prints nothing, so an export with this CLI fails.
export function fakePen(statusCode) {
  const file = join(mkdtempSync(join(tmpdir(), 'spectrail-fake-pen-')), 'pen.mjs');
  writeFileSync(file, `process.exit(process.argv[2] === 'status' ? ${Number(statusCode)} : 0);\n`);
  return file;
}
