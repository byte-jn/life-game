import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  addOrStack,
  DeathOutcome,
  Enchantment,
  EventEffect,
  findByName,
  Item,
  ItemValues,
  listOrNone,
  Mob,
  Player,
  Weapon,
} from '../src/model.js';
import { REVIVAL_GROUP } from '../src/rules.js';

const hand = () => new Weapon({ name: 'Hand', durability: -1, damage: 2, coolDown: 0.8, lootable: false });
const sword = () => new Weapon({ name: 'Sword', durability: 100, damage: 10, coolDown: 1.2 });
const totem = () => new Item({ name: 'Totem Of Undying', group: REVIVAL_GROUP });

/** @param {Partial<import('../src/model.js').PlayerData>} data */
function player(data = {}) {
  return new Player({ health: 1000, weapons: [sword()], ...data }, hand());
}

test('addOrStack increases an existing entry', () => {
  const items = [];
  const first = addOrStack(items, new Item({ name: 'Gold Coin', group: 'treasure' }));
  addOrStack(items, new Item({ name: 'Gemstone' }));
  assert.equal(addOrStack(items, new Item({ name: 'Gold Coin' })), first);
  assert.equal(items.length, 2);
  assert.equal(items[0].count, 2);
  assert.equal(String(items[0]), 'Gold Coin x2');
  assert.equal(String(items[1]), 'Gemstone');
  assert.equal(listOrNone(items), 'Gold Coin x2, Gemstone');
  assert.equal(listOrNone([]), '-');
  assert.equal(findByName(items, 'Gemstone'), items[1]);
  assert.equal(findByName(items, 'Ruby'), undefined);
});

test('stacking works for weapons and enchantments', () => {
  const weapons = [sword()];
  addOrStack(weapons, sword());
  assert.equal(weapons.length, 1);
  assert.equal(weapons[0].count, 2);
  const enchantments = [];
  const fire = new Enchantment({ name: 'Fire', change: new ItemValues() });
  addOrStack(enchantments, fire.copy());
  addOrStack(enchantments, fire.copy());
  assert.equal(String(enchantments[0]), 'Fire x2');
  assert.equal(fire.count, 1, 'the template is unchanged');
});

test('decrease never goes below zero', () => {
  const coin = new Item({ name: 'Gold Coin' });
  coin.decrease(5);
  assert.equal(coin.count, 0);
  assert.ok(coin.isEmpty());
});

test('weapon wear uses spare copies', () => {
  const stick = new Weapon({ name: 'Stick', count: 2, durability: 2, damage: 10, coolDown: 1 });
  assert.equal(stick.wear(1), false);
  assert.equal(stick.wear(1), false, 'first copy breaks, spare copy is used');
  assert.equal(stick.count, 1);
  assert.equal(stick.durability, 2);
  assert.equal(stick.wear(1), false);
  assert.equal(stick.wear(1), true, 'last copy breaks');
  assert.ok(stick.isEmpty());
});

test('unbreakable weapons never break', () => {
  const weapon = hand();
  for (let i = 0; i < 1000; i++) {
    assert.equal(weapon.wear(1), false);
  }
  assert.equal(weapon.durability, -1);
  assert.equal(String(weapon), 'Hand');
});

test('weapon text shows the rounded durability', () => {
  const weapon = sword();
  weapon.wear(12.5);
  assert.equal(String(weapon), 'Sword (88)');
  weapon.count = 2;
  assert.equal(String(weapon), 'Sword x2 (88)');
  const copy = weapon.copy();
  copy.wear(50);
  assert.equal(weapon.durability, 87.5, 'copies are independent');
  assert.equal(copy.maxDurability, 100);
  assert.equal(copy.lootable, true);
  assert.equal(hand().copy().lootable, false);
});

test('damage per second picks the best weapon', () => {
  assert.equal(sword().damagePerSecond(), 10 / 1.2);
  assert.equal(new Weapon({ name: 'Odd', damage: 5, coolDown: 0 }).damagePerSecond(), 5);
});

test('item values are percent', () => {
  const values = new ItemValues({ durabilityIncrease: -10, damageIncrease: 15, coolDownIncrease: 10 });
  assert.ok(Math.abs(values.durabilityFactor() - 0.9) < 1e-12);
  assert.ok(Math.abs(values.damageFactor() - 1.15) < 1e-12);
  assert.ok(Math.abs(values.coolDownFactor() - 1.1) < 1e-12);
  assert.equal(new Enchantment({ name: 'Dull' }).values().damageFactor(), 1);
});

test('gain effects are applied at least once', () => {
  assert.equal(new EventEffect({ name: 'gain_item', value: 0 }).times(), 1);
  assert.equal(new EventEffect({ name: 'gain_item', value: 3 }).times(), 3);
});

test('level up every two kills', () => {
  const p = player();
  p.health = 500;
  assert.equal(p.addKill(), false);
  assert.equal(p.addKill(), true);
  assert.equal(p.level, 2);
  assert.equal(p.maxHealth, 1100);
  // heals round(1100 * 0.25) = 275
  assert.equal(p.health, 775);
  assert.ok(Math.abs(p.damageFactor() - 1.05) < 1e-12);
});

test('level up heal is capped at max health', () => {
  const p = player();
  p.levelUp();
  assert.equal(p.health, 1100);
});

test('heal never exceeds max health', () => {
  const p = player();
  p.health = 990;
  p.heal(50);
  assert.equal(p.health, 1000);
  p.heal(-5);
  assert.equal(p.health, 1000);
});

test('alive player is unchanged by checkDeath', () => {
  const p = player();
  assert.equal(p.checkDeath(), DeathOutcome.ALIVE);
  assert.equal(p.health, 1000);
});

test('totem is used before a respawn', () => {
  const p = player({ respawns: 1, items: [totem()] });
  p.health = 0;
  assert.equal(p.checkDeath(), DeathOutcome.TOTEM);
  assert.equal(p.health, 1000);
  assert.deepEqual(p.items, []);
  assert.equal(p.deaths, 0);
});

test('totem beats permadeath', () => {
  const p = player({ noRespawn: true, items: [totem()] });
  p.health = 0;
  assert.equal(p.checkDeath(), DeathOutcome.TOTEM);
  assert.ok(p.isAlive());
  p.health = 0;
  assert.equal(p.checkDeath(), DeathOutcome.DEAD);
});

test('respawn with half health until the limit', () => {
  const p = player({ respawns: 1 });
  p.health = 0;
  assert.equal(p.checkDeath(), DeathOutcome.RESPAWN);
  assert.equal(p.health, 500);
  assert.equal(p.deaths, 1);
  assert.equal(p.respawnsLeft(), 0);
  p.health = 0;
  assert.equal(p.checkDeath(), DeathOutcome.DEAD);
  assert.equal(p.isAlive(), false);
  p.heal(100);
  assert.equal(p.health, 0, 'dead players do not heal');
  assert.equal(p.checkDeath(), DeathOutcome.DEAD);
});

test('unlimited respawns without a limit', () => {
  const p = player();
  for (let i = 0; i < 50; i++) {
    p.health = 0;
    assert.equal(p.checkDeath(), DeathOutcome.RESPAWN);
  }
  assert.equal(p.respawnsLeft(), null);
  assert.equal(p.deaths, 50);
});

test('permadeath with noRespawn', () => {
  const p = player({ health: 800, noRespawn: true, respawns: 5 });
  p.health = 0;
  assert.equal(p.checkDeath(), DeathOutcome.DEAD);
  assert.equal(p.deaths, 0);
  assert.equal(p.respawnsLeft(), 0);
});

test('Hand is replaced by a real weapon and comes back', () => {
  const p = new Player({ health: 100 }, hand());
  assert.equal(p.primaryWeapon.name, 'Hand');
  p.addWeapon(new Weapon({ name: 'Bow', durability: 60, damage: 8, coolDown: 1 }));
  assert.equal(p.weapons.length, 1);
  assert.equal(p.primaryWeapon.name, 'Bow');
  p.removeBrokenWeapon(p.primaryWeapon, hand());
  assert.equal(p.primaryWeapon.name, 'Hand');
});

test('the best weapon becomes primary', () => {
  const p = player({ health: 100 });
  p.addWeapon(new Weapon({ name: 'DiamondSword', durability: 300, damage: 20, coolDown: 1 }));
  assert.equal(p.primaryWeapon.name, 'DiamondSword');
  p.addWeapon(new Weapon({ name: 'Bow', durability: 60, damage: 8, coolDown: 1 }));
  assert.equal(p.primaryWeapon.name, 'DiamondSword');
  p.removeBrokenWeapon(p.primaryWeapon, hand());
  assert.equal(p.primaryWeapon.name, 'Sword');
});

test('player copies the template lists', () => {
  const weapons = [sword()];
  const p = player({ weapons });
  p.primaryWeapon.wear(10);
  assert.equal(weapons[0].durability, 100);
});

test('loot counts treasure items only', () => {
  const p = player({
    items: [new Item({ name: 'Gold Coin', count: 3, group: 'treasure' }), totem()],
  });
  assert.equal(p.lootCount(), 3);
});

test('mob max health is derived from health and scales with the level', () => {
  const mob = new Mob({ name: 'zombie', health: 150, regenerationRate: 10, weaponNames: ['Stone Axe'], weapons: [sword()] });
  assert.equal(mob.maxHealth, 150);
  assert.equal(mob.boss, false);
  assert.equal(mob.spawn(1).health, 150);
  // 150 * (1 + 0.08 * 2) = 174
  const spawned = mob.spawn(3);
  assert.equal(spawned.health, 174);
  assert.equal(spawned.maxHealth, 174);
  spawned.weapons[0].wear(50);
  assert.equal(mob.health, 150, 'the template is unchanged');
  assert.equal(mob.weapons[0].durability, 100);
});
