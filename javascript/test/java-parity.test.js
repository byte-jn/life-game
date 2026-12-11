// The game logic must match the Java version exactly: with the random
// numbers of java.util.Random, a game gives the same text as the Java
// program (outputs in test-helpers/java-games/, made with
// `java -cp "out:lib/*" Main --seed N --difficulty D --name Test --delay 0 --max-turns 200`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Catalog } from '../src/catalog.js';
import { Console } from '../src/console.js';
import { Game, gameOptions } from '../src/game.js';
import { JavaRandom } from '../src/java-random.js';
import { formatFixed } from '../src/rules.js';
import { DATA_DIR, Sink } from '../test-helpers/fixtures.js';

const GAMES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'test-helpers', 'java-games');

test('JavaRandom draws the numbers of java.util.Random', () => {
  // values printed by java.util.Random(42) and Random(-7)
  const random = new JavaRandom(42);
  assert.deepEqual(
    [random.nextDouble(), random.nextDouble(), random.nextDouble()],
    [0.7275636800328681, 0.6832234717598454, 0.30871945533265976],
  );
  assert.deepEqual(
    [10, 16, 7, 1, 1000000007, 2147483647].map((bound) => random.nextInt(bound)),
    [5, 11, 6, 0, 939977175, 969067502],
  );
  const negative = new JavaRandom(-7n);
  assert.equal(negative.nextInt(5), 2);
  assert.equal(negative.nextDouble(), 0.9014975826916275);
  assert.throws(() => random.nextInt(0), RangeError);
});

test('numbers are formatted like Java', () => {
  assert.equal(formatFixed(18.15, 1), '18.2');
  assert.equal(formatFixed(18.149, 1), '18.1');
  assert.equal(formatFixed(19.95, 1), '20.0');
  assert.equal(formatFixed(99.95, 1), '100.0');
  assert.equal(formatFixed(0, 1), '0.0');
  assert.equal(formatFixed(7, 1), '7.0');
  assert.equal(formatFixed(58.5, 0), '59');
  assert.equal(formatFixed(-1.25, 1), '-1.3');
});

const catalog = Catalog.load(DATA_DIR);
const files = readdirSync(GAMES).filter((name) => name.endsWith('.txt'));

test('there are Java games to compare with', () => {
  assert.ok(files.length >= 4);
});

for (const file of files) {
  const [, seed, difficulty] = /^seed(-?\d+)-difficulty(\d+)\.txt$/.exec(file) ?? [];
  test(`the game ${file} is the same as in Java`, async () => {
    const expected = readFileSync(path.join(GAMES, file), 'utf8').replace(/\r\n/g, '\n');
    const out = new Sink();
    const options = gameOptions({ seed: BigInt(seed), delayMs: 0, difficulty: Number(difficulty), name: 'Test', maxTurns: 200 });
    const game = await Game.create(catalog, options, Console.empty(), out, new JavaRandom(BigInt(seed)));
    await game.run();
    game.printSummary();
    assert.equal(out.text, expected);
  });
}
