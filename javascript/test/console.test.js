import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';

import { Console } from '../src/console.js';
import { Sink } from '../test-helpers/fixtures.js';

test('readInt asks again on invalid input', async () => {
  const console = Console.fromString('abc\n 4 \n');
  const out = new Sink();
  assert.equal(await console.readInt('Number?', out), 4);
  assert.equal(out.text, 'Number?\nPlease enter a number:\n');
});

test('readInt accepts signs and rejects numbers outside of int', async () => {
  const console = Console.fromString('+7\n-3\n2147483648\n1.5\n12\n');
  const out = new Sink();
  assert.equal(await console.readInt('', out), 7);
  assert.equal(await console.readInt('', out), -3);
  assert.equal(await console.readInt('', out), 12);
  assert.equal(out.text, 'Please enter a number:\nPlease enter a number:\n');
});

test('EOF returns null and stays EOF', async () => {
  const console = Console.fromString('x\n');
  const out = new Sink();
  assert.equal(await console.readInt('', out), null);
  assert.ok(console.eof);
  assert.equal(await console.readLine('Name?', out), null);
  assert.equal(out.text, 'Please enter a number:\nName?\n');
});

test('an empty console never reads', async () => {
  const console = Console.empty();
  assert.equal(await console.readLine('', new Sink()), null);
  assert.equal(await console.readInt('', new Sink()), null);
});

test('readLine trims and handles Windows line ends and a missing last line end', async () => {
  const console = Console.fromString('  Alice  \r\nBob');
  const out = new Sink();
  assert.equal(await console.readLine('', out), 'Alice');
  assert.equal(await console.readLine('', out), 'Bob');
  assert.equal(await console.readLine('', out), null);
});

test('lines that arrive later are waited for', async () => {
  const input = new PassThrough();
  const console = new Console(input);
  const out = new Sink();
  const pending = console.readLine('Name?', out);
  setTimeout(() => input.write('Zed\n'), 10);
  assert.equal(await pending, 'Zed');
  const next = console.readLine('', out);
  setTimeout(() => input.end(), 10);
  assert.equal(await next, null);
});

test('close stops reading', async () => {
  const input = new PassThrough();
  const console = new Console(input);
  input.write('1\n');
  assert.equal(await console.readInt('', new Sink()), 1);
  console.close();
  assert.equal(await console.readLine('', new Sink()), null);
});
