// Integration tests: the shared data folder, whole games and the program itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Catalog } from '../src/catalog.js';
import { Game, gameOptions, GameOutcome, outcomeText } from '../src/game.js';
import { Console } from '../src/console.js';
import { DATA_DIR, Sink } from '../test-helpers/fixtures.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, 'bin', 'life-game.js');
const catalog = Catalog.load(DATA_DIR);

async function play(seed, difficulty, maxTurns, name = null) {
  const out = new Sink();
  const options = gameOptions({ seed: BigInt(seed), delayMs: 0, difficulty, name, maxTurns });
  const game = await Game.create(catalog, options, Console.empty(), out);
  const outcome = await game.run();
  game.printSummary();
  return { outcome, turns: game.turn, game, text: out.text };
}

test('a game with a fixed seed runs to the end', async () => {
  const { outcome, turns, text } = await play(42, 3, 200);
  assert.ok(turns >= 1 && turns <= 200);
  if (outcome === GameOutcome.TURN_LIMIT) {
    assert.equal(turns, 200);
  }
  assert.ok(text.includes('--- Turn 1 ---'));
  assert.ok(/\[Turn 1\] Lv 1 \| HP \d+\/\d+ \| /.test(text) || text.includes('died'));
  assert.ok(text.includes(`Result:       ${outcomeText(outcome)}`));
  assert.ok(text.includes(`Turns:        ${turns}\n`));
  const again = await play(42, 3, 200);
  assert.equal(again.outcome, outcome);
  assert.equal(again.text, text, 'the same seed replays the same game');
});

test('different seeds give different games', async () => {
  assert.notEqual((await play(1, 3, 50, 'A')).text, (await play(2, 3, 50, 'A')).text);
});

test('the turn limit stops the game', async () => {
  const { outcome, turns, text } = await play(5, 1, 3);
  assert.equal(outcome, GameOutcome.TURN_LIMIT);
  assert.equal(turns, 3);
  assert.ok(text.includes('Result:       Turn limit reached - the journey ends here'));
});

test('every difficulty finishes', async () => {
  for (let code = 1; code <= 5; code++) {
    for (let seed = 1; seed <= 10; seed++) {
      const { outcome, turns, game } = await play(seed, code, 200);
      assert.ok(turns <= 200, `difficulty ${code}, seed ${seed}`);
      assert.ok(Object.values(GameOutcome).includes(outcome));
      if (outcome === GameOutcome.DEFEAT) {
        assert.equal(game.player.isAlive(), false);
      }
      if (code === 5) {
        assert.equal(game.player.deaths, 0, 'permadeath never respawns');
      }
    }
  }
});

test('easy games are mostly won', async () => {
  let wins = 0;
  for (let seed = 1; seed <= 20; seed++) {
    if ((await play(seed, 1, 200)).outcome === GameOutcome.VICTORY) {
      wins++;
    }
  }
  assert.ok(wins >= 18, `only ${wins} of 20 won on difficulty 1`);
});

test('the program plays a reproducible game', () => {
  const args = [BIN, '--seed', '1', '--delay', '0', '--max-turns', '200', '--difficulty', '3', '--name', 'Test'];
  const first = execFileSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  assert.ok(first.startsWith('Test sets out on difficulty "Do or die".\n'), first.slice(0, 200));
  assert.match(first, /Result: {7}(Victory|Defeat|Turn limit)/);
  assert.match(first, /\n={44}\n$/);
  const second = execFileSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  assert.equal(second, first);
});

test('the program finds the data from another folder and reads stdin until EOF', () => {
  const result = spawnSync(process.execPath, [BIN, '--seed', '3', '--delay', '0', '--max-turns', '2'], {
    cwd: path.parse(ROOT).root,
    encoding: 'utf8',
    input: '',
  });
  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.stdout.includes('No input, using difficulty 3'));
  assert.ok(result.stdout.includes('Name:         Hero'));
});

test('the program exits with 1 and a message on errors', () => {
  const result = spawnSync(process.execPath, [BIN, '--difficulty', 'x'], { encoding: 'utf8', input: '' });
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, "Error: --difficulty expects a number, got 'x'\nUse --help for the list of options.\n");
});
