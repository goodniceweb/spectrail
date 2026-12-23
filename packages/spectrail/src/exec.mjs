// The only way this package starts a process.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { delimiter, isAbsolute, join, sep } from 'node:path';

// `npx spectrail` puts the programs of its own download cache first on the PATH.
// An `openspec` there is not one that the user has.
/** userEnv(env) -> env without the npx cache on the PATH.
 * @param {Record<string, string|undefined>} env */
export function userEnv(env) {
  const out = { ...env };
  for (const key of Object.keys(out).filter((k) => k.toUpperCase() === 'PATH')) {
    out[key] = out[key].split(delimiter).filter((dir) => !dir.split(sep).includes('_npx')).join(delimiter);
  }
  return out;
}

// Windows names are not case sensitive, but a copy of process.env is.
const envValue = (env, name) => env[Object.keys(env).find((k) => k.toUpperCase() === name)];

// The full path of a command, from the PATH only. cmd.exe would look in the
// current folder first, and a project could have its own `npm.cmd` there.
function findOnWindows(command, env) {
  const types = (envValue(env, 'PATHEXT') || '.com;.exe;.bat;.cmd').split(';').filter(Boolean);
  const dirs = isAbsolute(command) ? [''] : (envValue(env, 'PATH') || '').split(';').filter((d) => isAbsolute(d));
  const names = /\.(com|exe|bat|cmd)$/i.test(command) ? [command] : types.map((type) => command + type);
  return dirs.flatMap((dir) => names.map((name) => (dir ? join(dir, name) : name))).find((f) => existsSync(f));
}

// In double quotes, cmd.exe reads `& | < > ^ ( )` as text. It still reads
// `"`, `%` and `!`, and there is no safe way to escape them.
function quote(value) {
  if (/["%!\r\n]/.test(value)) throw new Error(`This argument cannot be passed to a .cmd file: ${value}`);
  return `"${value.replace(/\\+$/, '$&$&')}"`;
}

/**
 * windowsCommand(command, args, env) -> what to start on Windows, or null when
 * the command is not found. npm, pnpm and yarn are `.cmd` files, and only
 * cmd.exe can run them.
 * @param {string} command @param {string[]} args @param {Record<string, string|undefined>} env
 * @returns {{ file: string, args: string[], windowsVerbatimArguments?: boolean } | null}
 */
export function windowsCommand(command, args, env) {
  const file = findOnWindows(command, env);
  if (!file) return null;
  if (!/\.(bat|cmd)$/i.test(file)) return { file, args };
  const line = [file, ...args].map(quote).join(' ');
  return { file: envValue(env, 'COMSPEC') || 'cmd.exe', args: ['/d', '/s', '/c', `"${line}"`], windowsVerbatimArguments: true };
}

/**
 * exec(command, args, { cwd, env }) -> { code, stdout, stderr }. There is no shell,
 * so the arguments are never interpreted. A command that is not found gives a
 * nonzero code. `env` adds values to the environment of the user.
 * @typedef {(command: string, args: string[], options: { cwd: string, env?: Record<string, string> }) =>
 *   Promise<{ code: number, stdout: string, stderr: string }>} Exec
 */

/** @type {Exec} */
export async function exec(command, args, { cwd, env: extra }) {
  const env = { ...userEnv(process.env), ...extra };
  const start = process.platform === 'win32' ? windowsCommand(command, args, env) : { file: command, args };
  if (!start) return { code: 127, stdout: '', stderr: `Command not found: ${command}` };
  const { file, args: list, ...options } = start;
  return new Promise((done) => {
    const stop = () => child.kill();
    const child = execFile(file, list, { ...options, cwd, env, maxBuffer: 32 * 1024 * 1024 }, (err, stdout, stderr) => {
      process.off('exit', stop);
      if (!err) return done({ code: 0, stdout, stderr });
      // `err.code` is a text, such as ENOENT, when the process did not start.
      return done({ code: typeof err.code === 'number' ? err.code : 127, stdout, stderr: stderr || err.message });
    });
    // When this process stops, the command must not go on writing.
    process.prependOnceListener('exit', stop);
    // No input: a command that asks a question stops, and does not wait.
    child.stdin?.end();
  });
}
