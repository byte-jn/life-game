import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  coolDown,
  coolDownFactor,
  damage,
  damageFactor,
  damageWithSpread,
  durabilityFactor,
  fight,
  Outcome,
  wear,
} from '../src/battle.js';
import { Enchantment, ItemValues, Mob, Weapon } from '../src/model.js';
import { NULL_OUTPUT } from '../src/output.js';
import { Random } from '../src/rng.js';
import { buildCatalog, Sink } from '../test-helpers/fixtures.js';

const fire = (count = 1) =>
  new Enchantment({
    name: 'Fire',
    count,
    change: new ItemValues({ durabilityIncrease: -10, damageIncrease: 15, coolDownIncrease: 10 }),
  });

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} != ${expected}`);

function catalog() {
  return buildCatalog([
    ['weapons', '{"name": "Hand", "durability": -1, "damage": 2, "coolDown": 0.8, "lootable": false}'],
    ['mobs', '{"name": "chicken", "health": 100}'],
    ['mobs', '{"name": "Demon King", "health": 100, "boss": true}'],
    ['locations', '{"name": "forest"}'],
    ['initialPlayer', '{"difficultyCode": 3, "health": 100}'],
  ]);
}

/** Player of the test catalog with the given weapons. */
function hero(catalog, weapons, health = 100) {
  const player = catalog.newPlayer(3);
  player.name = 'Hero';
  player.health = health;
  player.weapons = weapons;
  player.primaryWeapon = player.bestWeapon();
  return player;
}

test('enchantment factors multiply per count', () => {
  const enchantments = [fire(2)];
  close(damageFactor(enchantments), 1.15 * 1.15);
  close(durabilityFactor(enchantments), 0.81);
  close(coolDownFactor(enchantments), 1.21);
  close(wear(enchantments), 1 / 0.81);
  assert.equal(damageFactor([]), 1);
  assert.equal(wear([]), 1);
});

test('wear is limited for extreme durability factors', () => {
  const brittle = new Enchantment({ name: 'Corrosion', change: new ItemValues({ durabilityIncrease: -100 }) });
  assert.equal(wear([brittle]), 100);
});

test('damage formula', () => {
  const sword = new Weapon({ name: 'Sword', durability: 100, damage: 10, coolDown: 1.2 });
  // 10 x 1.15 x 1.05 (level 2) x 1.0 = 12.075 -> 12
  assert.equal(damageWithSpread(sword, [fire()], 1.05, 1.0), 12);
  // 10 x 1.5 x 1.1 = 16.5 -> 17 (half up)
  assert.equal(damageWithSpread(sword, [], 1.5, 1.1), 17);
  assert.equal(damageWithSpread(sword, [], 1.0, 0.9), 9);
  assert.equal(damageWithSpread(sword, [], 0, 1.0), 1, 'never below 1');
});

test('random damage stays in the spread', () => {
  const club = new Weapon({ name: 'Club', durability: 100, damage: 100, coolDown: 1.2 });
  const random = new Random(7);
  const seen = new Set();
  for (let i = 0; i < 1000; i++) {
    const hit = damage(club, [], 1, random);
    assert.ok(hit >= 90 && hit <= 110, String(hit));
    seen.add(hit);
  }
  assert.ok(seen.size > 15);
});

test('cool down is scaled and limited', () => {
  close(coolDown(new Weapon({ name: 'Bow', durability: 60, damage: 8, coolDown: 1 }), [fire()]), 1.1);
  assert.equal(coolDown(new Weapon({ name: 'Fast', durability: 60, damage: 8, coolDown: 0.01 }), []), 0.1);
});

test('the player wins and a broken weapon falls back to Hand', () => {
  const c = catalog();
  const player = hero(c, [new Weapon({ name: 'Stick', durability: 2, damage: 10, coolDown: 1 })]);
  const chicken = new Mob({ name: 'chicken', health: 25 });
  const out = new Sink();
  const result = fight(player, chicken, c, new Random(1), out);
  assert.equal(result.outcome, Outcome.WON);
  assert.equal(player.primaryWeapon.name, 'Hand');
  assert.ok(out.text.startsWith('Hero (100 HP, Stick) fights chicken (25 HP, Hand)\n'), out.text);
  assert.match(out.text, /  Hero hits with Stick for \d+ \(chicken \d+ HP\)/);
  assert.ok(out.text.includes('  Stick breaks!\n'), out.text);
  assert.ok(out.text.includes('  Hero now uses Hand.\n'), out.text);
  assert.match(out.text, /  Hero defeats chicken after \d+\.\d s of battle\.\n$/);
  // the player strikes first: the mob (Hand, 0.8 s) hits at most once per 0.8 s
  assert.ok(result.mobHits <= result.seconds / 0.8 + 1);
  assert.equal(chicken.health, 0);
});

test('a spare copy is used when a weapon breaks', () => {
  const c = catalog();
  const player = hero(c, [new Weapon({ name: 'Stick', count: 2, durability: 1, damage: 10, coolDown: 1 })]);
  const out = new Sink();
  fight(player, new Mob({ name: 'chicken', health: 8 }), c, new Random(1), out);
  assert.equal(player.primaryWeapon.name, 'Stick');
  assert.equal(player.primaryWeapon.count, 1);
  assert.ok(!out.text.includes('breaks!'), out.text);
});

test('Hand and unbreakable weapons never break in battle', () => {
  const c = catalog();
  const player = hero(c, [c.fallbackWeapon()], 100_000);
  const result = fight(player, new Mob({ name: 'chicken', health: 500 }), c, new Random(2), NULL_OUTPUT);
  assert.equal(result.outcome, Outcome.WON);
  assert.ok(result.playerHits > 100);
  assert.equal(player.primaryWeapon.name, 'Hand');
  assert.equal(player.primaryWeapon.durability, -1);
});

test('the player attacks first on ties', () => {
  const c = catalog();
  const player = hero(c, [new Weapon({ name: 'Club', durability: -1, damage: 1000, coolDown: 0.8 })], 1);
  const result = fight(player, new Mob({ name: 'chicken', health: 50 }), c, new Random(1), NULL_OUTPUT);
  assert.equal(result.outcome, Outcome.WON);
  assert.equal(result.mobHits, 0);
  assert.equal(result.playerHits, 1);
});

test('the mob regenerates and the player flees', () => {
  const c = catalog();
  const player = hero(c, [new Weapon({ name: 'Feather', durability: -1, damage: 1, coolDown: 1 })], 1_000_000);
  player.enemyDamageMultiplier = 0;
  // regenerates 100 / 10 = 10 HP per second
  const troll = new Mob({ name: 'troll', health: 1000, regenerationRate: 100 });
  const out = new Sink();
  const result = fight(player, troll, c, new Random(3), out);
  assert.equal(result.outcome, Outcome.FLED);
  assert.ok(troll.health >= 999, 'regeneration outpaces 1 damage per second');
  assert.ok(out.text.endsWith('Hero is exhausted and retreats from troll.\n'));
});

test('the player loses against a strong mob, and the mob weapon breaks', () => {
  const c = catalog();
  const player = hero(c, [new Weapon({ name: 'Feather', durability: -1, damage: 1, coolDown: 1 })], 5);
  player.enemyDamageMultiplier = 0.5;
  const king = new Mob({
    name: 'Demon King',
    health: 1000,
    boss: true,
    weapons: [new Weapon({ name: 'Twig', durability: 1, damage: 2, coolDown: 1 })],
  });
  const out = new Sink();
  const result = fight(player, king, c, new Random(3), out);
  assert.equal(result.outcome, Outcome.LOST);
  assert.equal(player.health, 0);
  assert.ok(out.text.includes("  Demon King's Twig breaks!\n"), out.text);
  assert.ok(out.text.includes('  Demon King hits with Hand for'), out.text);
  assert.match(out.text, /Demon King defeats Hero after/);
});

test('the same seed gives the same battle', () => {
  const run = () => {
    const c = catalog();
    const player = hero(c, [new Weapon({ name: 'Sword', durability: 100, damage: 10, coolDown: 1.2 })], 60);
    const out = new Sink();
    fight(player, new Mob({ name: 'chicken', health: 80, weapons: [c.fallbackWeapon()] }), c, new Random(11), out);
    return out.text;
  };
  assert.equal(run(), run());
});
