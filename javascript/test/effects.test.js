import { test } from 'node:test';
import assert from 'node:assert/strict';

import { apply, reducedDamage, regeneration } from '../src/effects.js';
import { EventEffect, Info } from '../src/model.js';
import { NULL_OUTPUT } from '../src/output.js';
import { Random } from '../src/rng.js';
import { INFO_BANDIT_RUMOR, INFO_HIDDEN_PATH, INFO_SAFE_REST } from '../src/rules.js';
import { buildCatalog, Sink } from '../test-helpers/fixtures.js';

const info = (name) => new Info({ name, group: 'traveler' });

function catalog() {
  return buildCatalog([
    ['weapons', '{"name": "Hand", "durability": -1, "damage": 2, "coolDown": 0.8, "lootable": false}'],
    ['weapons', '{"name": "Hellfire Scythe", "durability": -1, "damage": 40, "coolDown": 1.6, "lootable": false}'],
    ['weapons', '{"name": "DiamondSword", "durability": 300, "damage": 20, "coolDown": 1.0}'],
    ['enchantments', '{"name": "Fire", "change": {"damageIncrease": 15}}'],
    ['items', '{"name": "Gold Coin", "group": "treasure"}'],
    ['items', '{"name": "Totem Of Undying", "group": "revival_tools"}'],
    ['infos', '{"name": "Hidden Path", "description": "path", "group": "traveler"}'],
    ['mobs', '{"name": "chicken", "health": 100}'],
    ['mobs', '{"name": "Demon King", "health": 100, "boss": true}'],
    ['locations', '{"name": "forest"}'],
    ['initialPlayer', '{"difficultyCode": 3, "health": 1000, "regenerationRate": 15}'],
  ]);
}

function hero(c) {
  const player = c.newPlayer(3);
  player.name = 'Hero';
  return player;
}

test('infos reduce health loss', () => {
  const player = hero(catalog());
  assert.equal(reducedDamage(player, 30), 30);
  player.infos.push(info(INFO_HIDDEN_PATH));
  assert.equal(reducedDamage(player, 30), 15);
  player.infos.push(info(INFO_BANDIT_RUMOR));
  // 30 x 0.375 = 11.25
  assert.equal(reducedDamage(player, 30), 11);
  player.infos.shift();
  // 30 x 0.75 = 22.5 -> 23
  assert.equal(reducedDamage(player, 30), 23);
});

test('Safe Rest doubles regeneration in the village only', () => {
  const player = hero(catalog());
  assert.equal(regeneration(player, 'village'), 15);
  player.infos.push(info(INFO_SAFE_REST));
  assert.equal(regeneration(player, 'village'), 30);
  assert.equal(regeneration(player, 'forest'), 15);
});

test('effects change the player', () => {
  const c = catalog();
  const player = hero(c);
  const random = new Random(5);
  const out = new Sink();
  const run = (data) => apply(new EventEffect(data), player, c, random, out);

  run({ name: 'lose_health', value: 300 });
  assert.equal(player.health, 700);
  run({ name: 'heal', value: 150 });
  assert.equal(player.health, 850);
  run({ name: 'gain_item', value: 3, group: 'treasure' });
  assert.equal(player.lootCount(), 3);
  assert.equal(player.items.length, 1);
  run({ name: 'gain_info', value: 1, group: 'traveler' });
  assert.ok(player.knows('Hidden Path'));
  run({ name: 'gain_info', value: 1, group: 'traveler' });
  assert.equal(player.infos.length, 1, 'infos do not stack');
  assert.equal(player.infos[0].count, 1);
  run({ name: 'lose_health', value: -5 });
  run({ name: 'heal', value: -5 });
  assert.equal(player.health, 850);
  run({ name: 'gain_weapon', value: 1 });
  // only the DiamondSword is lootable, and it replaces the Hand
  assert.equal(player.weapons.length, 1);
  assert.equal(player.primaryWeapon.name, 'DiamondSword');
  run({ name: 'gain_enchantment', value: 2 });
  assert.equal(player.enchantments[0].count, 2);
  assert.equal(c.enchantments[0].count, 1, 'the template is unchanged');

  for (const line of [
    'Hero loses 300 health.',
    'Hero recovers 150 health.',
    'Hero finds: Gold Coin',
    'Hero learns: Hidden Path - path',
    'Hero has heard it all before.',
    'Hero loses 0 health.',
    'Hero recovers 0 health.',
    'Hero finds a weapon: DiamondSword. Primary weapon: DiamondSword',
    'Hero gains an enchantment: Fire x2',
  ]) {
    assert.ok(out.text.includes(`${line}\n`), `${line} in ${out.text}`);
  }
});

test('heal respects max health', () => {
  const c = catalog();
  const player = hero(c);
  player.health = 990;
  const out = new Sink();
  apply(new EventEffect({ name: 'heal', value: 50 }), player, c, new Random(1), out);
  assert.equal(player.health, 1000);
  assert.equal(out.text, 'Hero recovers 10 health.\n');
});

test('a reduced loss is reported', () => {
  const c = catalog();
  const player = hero(c);
  player.infos.push(info(INFO_HIDDEN_PATH));
  const out = new Sink();
  apply(new EventEffect({ name: 'lose_health', value: 10 }), player, c, new Random(5), out);
  assert.equal(out.text, 'Hero knows the area and loses only 5 health instead of 10.\n');
  assert.equal(player.health, 995);
});

test('gain_weapon never gives Hand or the boss weapon', () => {
  const c = catalog();
  const player = hero(c);
  const random = new Random(9);
  for (let i = 0; i < 50; i++) {
    apply(new EventEffect({ name: 'gain_weapon', value: 1 }), player, c, random, NULL_OUTPUT);
  }
  assert.deepEqual(player.weapons.map((weapon) => weapon.name), ['DiamondSword']);
  assert.equal(player.weapons[0].count, 50);
});

test('gain_item uses the group, without group every item', () => {
  const c = catalog();
  const player = hero(c);
  const random = new Random(4);
  apply(new EventEffect({ name: 'gain_item', value: 20, group: 'revival_tools' }), player, c, random, NULL_OUTPUT);
  assert.deepEqual(player.items.map(String), ['Totem Of Undying x20']);
  apply(new EventEffect({ name: 'gain_item', value: 40 }), player, c, random, NULL_OUTPUT);
  assert.ok(player.lootCount() > 0);
  assert.ok(player.items.find((item) => item.name === 'Totem Of Undying').count > 20);
});

test('an unknown effect is an error', () => {
  const c = catalog();
  assert.throws(() => apply(new EventEffect({ name: 'teleport' }), hero(c), c, new Random(1), NULL_OUTPUT), /Unknown effect 'teleport'/);
});
