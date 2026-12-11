import { test } from 'node:test';
import assert from 'node:assert/strict';

import { main, parseArgs, USAGE } from '../src/cli.js';
import { Console } from '../src/console.js';
import { UsageError } from '../src/errors.js';
import { DATA_DIR, Sink } from '../test-helpers/fixtures.js';

test('defaults', () => {
  assert.deepEqual(parseArgs([]), { seed: null, delayMs: 300, difficulty: null, name: null, maxTurns: 0, data: null });
});

test('all options', () => {
  const options = parseArgs(['--seed', '7', '--delay', '0', '--difficulty', '4', '--name', 'Max', '--max-turns', '99', '--data', 'dir']);
  assert.deepEqual(options, { seed: 7n, delayMs: 0, difficulty: 4, name: 'Max', maxTurns: 99, data: 'dir' });
});

test('seeds cover the 64 bit range, also negative', () => {
  assert.equal(parseArgs(['--seed', '-9223372036854775808']).seed, -(2n ** 63n));
  assert.equal(parseArgs(['--seed', '+9223372036854775807']).seed, 2n ** 63n - 1n);
});

test('--help returns null', () => {
  assert.equal(parseArgs(['--seed', '1', '--help']), null);
  assert.equal(parseArgs(['-h']), null);
});

test('invalid options are errors with clear messages', () => {
  const cases = [
    [['--seed'], '--seed needs a value'],
    [['--seed', 'x'], "--seed expects a number, got 'x'"],
    [['--seed', '9223372036854775808'], "--seed expects a number, got '9223372036854775808'"],
    [['--seed', '1.5'], "--seed expects a number, got '1.5'"],
    [['--delay', '-5'], '--delay must be at least 0'],
    [['--fast'], 'Unknown option --fast'],
    [['--difficulty', '4294967299'], '--difficulty is too large: 4294967299'],
    [['--max-turns', '4294967296'], '--max-turns is too large: 4294967296'],
    [['--max-turns', '-1'], '--max-turns must be at least 0'],
    [['--difficulty', '0'], '--difficulty must be at least 1'],
    [['--name', '--delay', '0'], '--name needs a value'],
    [['--data'], '--data needs a value'],
  ];
  for (const [args, message] of cases) {
    assert.throws(() => parseArgs(args), (error) => error instanceof UsageError && error.message === message, args.join(' '));
  }
});

/** Runs main with collected output. */
async function run(args, input = null) {
  const stdout = new Sink();
  const stderr = new Sink();
  const console = () => (input === null ? Console.empty() : Console.fromString(input));
  const code = await main(args, { stdout, stderr, console });
  return { code, stdout: stdout.text, stderr: stderr.text };
}

test('main prints the help', async () => {
  assert.deepEqual(await run(['--help']), { code: 0, stdout: USAGE, stderr: '' });
});

test('main reports invalid options with exit code 1', async () => {
  assert.deepEqual(await run(['--fast']), {
    code: 1,
    stdout: '',
    stderr: 'Error: Unknown option --fast\nUse --help for the list of options.\n',
  });
});

test('main reports data and difficulty errors with exit code 1', async () => {
  const missing = await run(['--data', 'does-not-exist', '--difficulty', '3']);
  assert.equal(missing.code, 1);
  assert.match(missing.stderr, /^Error: Data folder not found: .*does-not-exist/);
  const unknown = await run(['--data', DATA_DIR, '--difficulty', '9', '--delay', '0']);
  assert.deepEqual(unknown, { code: 1, stdout: '', stderr: 'Error: Unknown difficulty 9\n' });
});

test('main plays a game with the console input', async () => {
  const result = await run(['--data', DATA_DIR, '--seed', '5', '--delay', '0', '--max-turns', '5'], 'abc\n2\nAnna\n');
  assert.equal(result.code, 0);
  assert.equal(result.stderr, '');
  assert.ok(result.stdout.includes('Please enter a number'), result.stdout);
  assert.ok(result.stdout.includes('Name:         Anna'), result.stdout);
  assert.ok(result.stdout.includes("Difficulty:   Don't hurt me (easy)"), result.stdout);
});

test('main uses the defaults at the end of the input', async () => {
  const result = await run(['--data', DATA_DIR, '--seed', '5', '--delay', '0', '--max-turns', '3']);
  assert.equal(result.code, 0);
  assert.ok(result.stdout.includes('Difficulty:   Do or die (normal)'), result.stdout);
  assert.ok(result.stdout.includes('Name:         Hero'), result.stdout);
});
