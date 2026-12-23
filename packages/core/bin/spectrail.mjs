#!/usr/bin/env node
// spectrail <command> [--config <file>] [--port <n>] [--force]
//   dev      build the site, serve it, and rebuild on each change
//   build    write the static site to <workDir>/dist
//   check    run the plugin checks; exit code 1 on an error
//   prepare  run the slow plugin steps only (for example the screen export)
//
// The `spectrail` package has a program with the same name. npm links only one of
// the two, and that is this one. So it takes the commands of that package (`init`
// and `add`) when the package is there.
import { main } from '../src/cli.mjs';

async function moreCommands() {
  let url;
  try {
    url = import.meta.resolve('spectrail/commands');
  } catch {
    return {};
  }
  return (await import(url)).commands;
}

process.exitCode = await main(process.argv.slice(2), { commands: await moreCommands() });
