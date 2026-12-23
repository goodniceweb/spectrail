#!/usr/bin/env node
// The CLI of @spectrail/core, with `init` and `add`.
import { main } from '@spectrail/core/cli';
import { commands } from '../src/commands.mjs';

process.exitCode = await main(process.argv.slice(2), { commands });
