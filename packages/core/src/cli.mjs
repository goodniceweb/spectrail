import { build, check, dev, prepare } from './commands.mjs';
import { loadConfig } from './config.mjs';
import { createContext } from './context.mjs';

const USAGE = `Usage: spectrail <dev|build|check|prepare> [--config <file>] [--port <n>] [--force]`;

// The commands that read the config of the project.
const CONFIG_COMMANDS = ['dev', 'build', 'check', 'prepare'];

/**
 * A command that runs before the config is loaded, for example `init`.
 * `run` gets the arguments after the name and gives the exit code.
 * @typedef {{ describe: string, run: (args: string[]) => Promise<number> }} Command
 */

/** usage(commands) -> the usage text. @param {Record<string, Command>} commands */
function usage(commands) {
  const lines = Object.entries(commands).map(([name, c]) => `  ${name.padEnd(22)} ${c.describe}`);
  return lines.length ? `${USAGE}\nCommands:\n${lines.join('\n')}` : USAGE;
}

// inSpectrail(command, commands) -> a line for a command that is only in the `spectrail` package, or nothing.
const inSpectrail = (command, commands) => (['init', 'add'].includes(command) && !Object.hasOwn(commands, command)
  ? `\n\`${command}\` is in the \`spectrail\` package. Install it first: npm i -D spectrail` : '');

// errorText(err, command, commands) -> the message of an error. A project with no
// config gets the hint for `init`, if this CLI has that command.
function errorText(err, command, commands) {
  const hint = err.code === 'NO_CONFIG' && CONFIG_COMMANDS.includes(command) && Object.hasOwn(commands, 'init');
  if (hint) return `${err.message}\nRun: npx spectrail init`;
  return err.code === 'NO_CONFIG' ? err.message + inSpectrail(command, commands) : err.message;
}

function option(args, name) {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

// pluginCommand(ctx, command, args) -> the exit code of a command that a plugin adds, or null.
// A plugin adds commands with `commands: { name: { describe, run(ctx, args) } }`.
async function pluginCommand(ctx, command, args) {
  const owner = ctx.config.plugins.find((p) => p.commands?.[command]);
  if (!owner) return null;
  return (await owner.commands[command].run(ctx, args.slice(1))) || 0;
}

// unknownCommand(ctx, command, commands) -> exit code 1, after a message with the plugin commands.
function unknownCommand(ctx, command, commands) {
  const extra = ctx.config.plugins.flatMap((p) =>
    Object.entries(p.commands || {}).map(([name, c]) => `  ${name.padEnd(22)} ${c.describe || ''} (${p.name})`));
  console.error(`Unknown command: ${command}${inSpectrail(command, commands)}\n${usage(commands)}${extra.length ? `\nPlugin commands:\n${extra.join('\n')}` : ''}`);
  return 1;
}

// runCommand(ctx, args, commands) -> exit code of the command in args[0].
async function runCommand(ctx, args, commands) {
  const command = args[0];
  const force = args.includes('--force');
  switch (command) {
    case 'dev':
      await dev(ctx, { port: Number(option(args, '--port') || process.env.PORT || 0) || undefined });
      return 0;
    case 'build':
      await build(ctx, { force });
      return 0;
    case 'check':
      return await check(ctx, { force });
    case 'prepare':
      await prepare(ctx, { force });
      return 0;
    default:
      return (await pluginCommand(ctx, command, args)) ?? unknownCommand(ctx, command, commands);
  }
}

/**
 * main(args, { commands }) -> exit code. The dev command keeps the process open.
 * `commands` run without a config.
 * @param {string[]} args
 * @param {{ commands?: Record<string, Command> }} [options]
 */
export async function main(args, { commands = {} } = {}) {
  const command = args[0];
  if (!command || command === '--help' || command === '-h') {
    console.log(usage(commands));
    return command ? 0 : 1;
  }
  try {
    if (Object.hasOwn(commands, command)) return await commands[command].run(args.slice(1));
    const ctx = createContext(await loadConfig(option(args, '--config')));
    return await runCommand(ctx, args, commands);
  } catch (err) {
    console.error(`[spectrail] ERROR: ${errorText(err, command, commands)}`);
    return 1;
  }
}
