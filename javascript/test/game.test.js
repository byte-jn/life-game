import { test } from 'node:test';
import assert from 'node:assert/strict';

import { Console } from '../src/console.js';
import { UsageError } from '../src/errors.js';
import { Game, gameOptions, GameOutcome, outcomeText } from '../src/game.js';
import { buildCatalog, Sink } from '../test-helpers/fixtures.js';

function catalog() {
  return buildCatalog([
    ['weapons', '{"name": "Hand", "durability": -1, "damage": 2, "coolDown": 0.8, "lootable": false}'],
    ['weapons', '{"name": "Sword", "durability": 100, "damage": 10, "coolDown": 1.2}'],
    ['mobs', '{"name": "chicken", "health": 30, "weapon": ["Sword"]}'],
    ['mobs', '{"name": "Demon King", "health": 60, "boss": true}'],
    ['events', '{"name": "spring", "description": "Water.", "effect": {"name": "heal", "value": 10}}'],
    ['locations', '{"name": "village", "description": "Houses.", "possibleEvents": ["spring"]}'],
    [
      'initialPlayer',
      '{"difficultySlogan": "Easy", "difficulty": "easy", "difficultyCode": 1, "name": "Baby", "health": 500, "regenerationRate": 5, "weapon": ["Sword"]}',
    ],
    [
      'initialPlayer',
      '{"difficultySlogan": "Hard", "difficulty": "hard", "difficultyCode": 3, "health": 50, "weapon": ["Sword"], "noRespawn": true, "enemyDamageMultiplier": 50}',
    ],
  ]);
}

const options = (seed, difficulty, extra = {}) =>
  gameOptions({ seed: BigInt(seed), delayMs: 0, difficulty, maxTurns: 300, ...extra });

async function play(c, opts, input = null) {
  const out = new Sink();
  const game = await Game.create(c, opts, input === null ? Console.empty() : Console.fromString(input), out);
  const outcome = await game.run();
  game.printSummary();
  return { game, outcome, text: out.text };
}

test('default options', () => {
  assert.deepEqual(gameOptions(), { seed: null, delayMs: 300, difficulty: null, name: null, maxTurns: 0, data: null });
});

test('an easy game is won and reproducible', async () => {
  const c = catalog();
  const first = await play(c, options(9, 1));
  assert.equal(first.outcome, GameOutcome.VICTORY);
  assert.ok(first.text.startsWith('Baby sets out on difficulty "Easy".\n\n--- Turn 1 ---\n'), first.text);
  assert.ok(first.text.includes('The sky turns black. The Demon King blocks the way!'));
  assert.ok(first.text.includes('The Demon King falls. The land is free, and songs about Baby will be sung for ages.'));
  assert.ok(first.text.includes(`Result:       ${outcomeText(GameOutcome.VICTORY)}`));
  assert.ok(first.game.player.kills >= 13);
  assert.equal((await play(c, options(9, 1))).text, first.text, 'same seed, same game');
  assert.notEqual((await play(c, options(10, 1))).text, first.text, 'other seed, other game');
});

test('permadeath ends with a defeat', async () => {
  const { game, outcome, text } = await play(catalog(), options(1, 3));
  assert.equal(game.player.name, 'Hero');
  assert.equal(outcome, GameOutcome.DEFEAT);
  assert.equal(game.player.isAlive(), false);
  assert.equal(game.player.deaths, 0);
  assert.ok(text.includes('Hero died. There is no coming back. The darkness wins.'));
  assert.ok(text.includes('Result:       Defeat - the hero is dead for good'));
});

test('the turn limit ends the game', async () => {
  const { game, outcome, text } = await play(catalog(), options(1, 1, { maxTurns: 2 }));
  assert.equal(outcome, GameOutcome.TURN_LIMIT);
  assert.equal(game.turn, 2);
  assert.match(game.statusLine(), /^\[Turn 2\] Lv \d+ \| HP \d+\/\d+ \| Sword( x\d+)? \(\d+\) \| Kills \d+ \| Deaths 0 \| Loot 0$/);
  assert.ok(text.includes('Result:       Turn limit reached - the journey ends here'));
  assert.equal(game.location?.name, 'village');
});

test('difficulty and name are asked', async () => {
  const out = new Sink();
  const game = await Game.create(catalog(), options(1, null, { maxTurns: 1 }), Console.fromString('7\n3\n  Zed \n'), out);
  assert.equal(game.player.difficultyCode, 3);
  assert.equal(game.player.name, 'Zed');
  assert.ok(out.text.startsWith('Choose one of the difficulties:\n 1 - Easy (easy)\n 3 - Hard (hard)\n\n'), out.text);
  assert.ok(out.text.includes('Unknown difficulty, try again'));
  assert.ok(out.text.includes('How would you like to be known under: \n'));
});

test('the end of the input uses the defaults and never loops', async () => {
  const out = new Sink();
  const game = await Game.create(catalog(), options(1, null), Console.fromString('7\n'), out);
  assert.equal(game.player.difficultyCode, 3);
  assert.equal(game.player.name, 'Hero');
  assert.ok(out.text.includes('Unknown difficulty, try again\n'));
  assert.ok(out.text.includes('No input, using difficulty 3\n'));
});

test('an empty name gives Hero, the name of the difficulty is not asked', async () => {
  const empty = await Game.create(catalog(), options(1, 3), Console.fromString('\n'));
  assert.equal(empty.player.name, 'Hero');
  const out = new Sink();
  const named = await Game.create(catalog(), options(1, 1), Console.fromString('Ignored\n'), out);
  assert.equal(named.player.name, 'Baby');
  assert.equal(out.text, '');
});

test('the name option wins, blank names do not', async () => {
  assert.equal((await Game.create(catalog(), options(1, 1, { name: 'Sim' }))).player.name, 'Sim');
  assert.equal((await Game.create(catalog(), options(1, 1, { name: '  ' }))).player.name, 'Baby');
});

test('an unknown difficulty is an error', async () => {
  await assert.rejects(Game.create(catalog(), options(1, 9)), (error) => error instanceof UsageError && error.message === 'Unknown difficulty 9');
});

test('a game without seed runs too', async () => {
  const game = await Game.create(catalog(), gameOptions({ delayMs: 0, difficulty: 1, maxTurns: 3 }));
  assert.equal(await game.run(), GameOutcome.TURN_LIMIT);
});

test('the delay pauses after each turn', async () => {
  const game = await Game.create(catalog(), options(1, 1, { maxTurns: 2, delayMs: 30 }));
  const start = Date.now();
  await game.run();
  assert.ok(Date.now() - start >= 50, `${Date.now() - start} ms`);
});

test('the summary has all fields', async () => {
  const { game, text } = await play(catalog(), options(4, 1));
  const summary = game.summary().split('\n');
  assert.equal(summary.length, 16);
  assert.equal(summary[0], '='.repeat(44));
  for (const [index, field] of [
    'Result:', 'Name:', 'Difficulty:', 'Turns:', 'Level:', 'Kills:', 'Deaths:', 'Loot:',
    'HP:', 'Weapon:', 'Weapons:', 'Enchantments:', 'Items:', 'Infos:',
  ].entries()) {
    assert.ok(summary[index + 1].startsWith(field.padEnd(14)), summary[index + 1]);
  }
  assert.equal(summary[3], 'Difficulty:   Easy (easy)');
  assert.equal(summary[13], 'Items:        -');
  assert.ok(text.endsWith(`\n\n${game.summary()}\n`));
});
