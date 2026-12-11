#!/usr/bin/env node
// @ts-check
// Command line entry point: node bin/life-game.js --help
import { main } from '../src/cli.js';

// the reader of the output went away (e.g. `| head`): nothing to report
process.stdout.on('error', (error) => {
  if (/** @type {NodeJS.ErrnoException} */ (error).code === 'EPIPE') {
    process.exit(0);
  }
  throw error;
});

process.exitCode = await main(process.argv.slice(2));
