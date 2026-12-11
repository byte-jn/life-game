import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, rmSync } from 'node:fs';
import path from 'node:path';

import { Catalog, CatalogData, defaultDataDirs, findDataDir, FOLDERS, loadCatalog, parseEntity } from '../src/catalog.js';
import { DataError } from '../src/errors.js';
import { KNOWN_EFFECTS } from '../src/model.js';
import { buildCatalog, copyOfData, DATA_DIR } from '../test-helpers/fixtures.js';

/** A small, valid data set. */
function valid() {
  return [
    ['weapons', '{"name": "Hand", "durability": -1, "damage": 2, "coolDown": 0.8, "lootable": false}'],
    ['weapons', '{"name": "Sword", "durability": 100, "damage": 10, "coolDown": 1.2}'],
    ['enchantments', '{"name": "Fire", "description": "hot", "change": {"damageIncrease": 15}}'],
    ['items', '{"name": "Gold Coin", "group": "treasure"}'],
    ['infos', '{"name": "Hidden Path", "group": "traveler"}'],
    ['events', '{"name": "ambush", "description": "Bandits!", "effect": {"name": "lose_health", "value": 10}}'],
    ['locations', '{"name": "forest", "description": "trees", "possibleEvents": ["ambush"]}'],
    ['mobs', '{"name": "zombie", "health": 150, "regenerationRate": 10, "weapon": ["Sword"]}'],
    ['mobs', '{"name": "Demon King", "health": 1400, "weapon": ["Sword"], "boss": true}'],
    [
      'initialPlayer',
      '{"difficultySlogan": "Do or die", "difficulty": "normal", "difficultyCode": 3, "health": 1000, "weapon": ["Sword"], "enchantments": ["Fire"], "items": ["Gold Coin"], "infos": ["Hidden Path"]}',
    ],
  ];
}

function replace(folder, json) {
  const files = valid();
  files[files.findIndex(([f]) => f === folder)][1] = json;
  return files;
}

function errors(files) {
  try {
    buildCatalog(files);
  } catch (error) {
    assert.ok(error instanceof DataError, String(error));
    assert.ok(error.problems.length > 0, error.message);
    return error.problems;
  }
  assert.fail('expected invalid data');
}

test('valid data loads and resolves', () => {
  const catalog = buildCatalog(valid());
  assert.equal(catalog.regularMobs().length, 1);
  assert.equal(catalog.boss().name, 'Demon King');
  const player = catalog.newPlayer(3);
  assert.ok(player);
  assert.equal(player.primaryWeapon.name, 'Sword');
  assert.equal(player.enchantments.length, 1);
  assert.equal(player.lootCount(), 1);
  assert.ok(player.knows('Hidden Path'));
  assert.equal(catalog.newPlayer(9), undefined);
  assert.equal(catalog.mobs[0].weapons[0].name, 'Sword');
});

test('unknown JSON fields are errors with file name and line', () => {
  assert.throws(
    () => buildCatalog(replace('items', '{"name": "Gold Coin",\n "groop": "treasure"}')),
    (error) =>
      error instanceof DataError &&
      error.message.startsWith('Invalid JSON in items/3.json (line 2, column 2): unknown field "groop"'),
  );
  assert.throws(
    () => buildCatalog(replace('events', '{"name": "ambush", "effect": {"name": "heal", "valu": 1}}')),
    /unknown field "valu" in "effect"/,
  );
});

test('malformed JSON is an error with the line', () => {
  assert.throws(
    () => buildCatalog(replace('locations', '{"name": "forest",\n,}')),
    (error) => error instanceof DataError && error.message.startsWith('Invalid JSON in locations/6.json (line 2, column 1): '),
  );
  assert.throws(() => buildCatalog(replace('locations', '{"name": "forest",')), /Invalid JSON in locations\/6\.json \(line 1/);
});

test('wrong types are errors', () => {
  const cases = [
    ['mobs', '{"name": "zombie", "health": "150"}', 'field "health" must be an integer, got "150"'],
    ['mobs', '{"name": "zombie", "health": 1.5}', 'field "health" must be an integer, got 1.5'],
    ['mobs', '{"name": "zombie", "weapon": "Sword"}', 'field "weapon" must be a list of strings'],
    ['mobs', '{"name": "zombie", "boss": "yes"}', 'field "boss" must be true or false'],
    ['weapons', '{"name": "Hand", "damage": "2"}', 'field "damage" must be a number'],
    ['items', '{"name": 7}', 'field "name" must be a string, got 7'],
    ['items', '{"name": "Coin", "count": -1}', 'field "count" must be a non-negative integer'],
    ['items', '[]', 'the file must be an object, got a list'],
    ['events', '{"name": "x", "effect": 5}', 'field "effect" must be an object, got 5'],
  ];
  for (const [folder, json, message] of cases) {
    assert.throws(() => parseEntity(folder, 'file.json', json), (error) => error.message.includes(message), json);
  }
});

test('unknown effects are reported', () => {
  const problems = errors(replace('events', '{"name": "ambush", "effect": {"name": "teleport", "value": 1}}'));
  assert.deepEqual(problems, [
    `event 'ambush' has unknown effect 'teleport', known: [${KNOWN_EFFECTS.join(', ')}]`,
  ]);
});

test('an event without effect is reported', () => {
  assert.deepEqual(errors(replace('events', '{"name": "ambush"}')), ["event 'ambush' has no effect"]);
});

test('unknown references are collected', () => {
  const files = valid();
  files.push(['locations', '{"name": "lake", "possibleEvents": ["flood"]}']);
  files.push(['mobs', '{"name": "ghost", "health": 5, "weapon": ["Laser"], "enchantments": ["Ice"]}']);
  files.push([
    'initialPlayer',
    '{"difficultyCode": 9, "health": 5, "weapon": ["Gun"], "enchantments": ["Ice"], "items": ["Ring"], "infos": ["Map"]}',
  ]);
  assert.deepEqual(errors(files), [
    "location 'lake' uses unknown event 'flood'",
    "mob 'ghost' uses unknown weapon 'Laser'",
    "mob 'ghost' uses unknown enchantment 'Ice'",
    'difficulty 9 uses unknown weapon \'Gun\'',
    "difficulty 9 uses unknown enchantment 'Ice'",
    "difficulty 9 uses unknown item 'Ring'",
    "difficulty 9 uses unknown info 'Map'",
  ]);
});

test('missing Hand, boss and content are reported', () => {
  const files = valid()
    .filter(([folder, json]) => !['locations', 'initialPlayer'].includes(folder) && !json.includes('Hand'))
    .map(([folder, json]) =>
      json.includes('Demon King') ? ['mobs', '{"name": "Demon King", "health": 9, "boss": false}'] : [folder, json],
    );
  const problems = errors(files);
  assert.deepEqual(problems, [
    "weapon 'Hand' (fallback) is missing",
    'no difficulty in initialPlayer/',
    'expected exactly one mob with "boss": true, found 0',
    'no location in locations/',
  ]);
  assert.ok(DataError.invalidData(problems).message.startsWith("Invalid game data:\n  - weapon 'Hand'"));
});

test('two bosses and no regular mob are reported', () => {
  const files = valid().filter(([, json]) => !json.includes('zombie'));
  files.push(['mobs', '{"name": "Lich", "health": 9, "boss": true}']);
  assert.deepEqual(errors(files), ['expected exactly one mob with "boss": true, found 2', 'no regular mob in mobs/']);
});

test('duplicates and bad numbers are reported', () => {
  const files = valid();
  files.push(['weapons', '{"name": "Sword", "durability": 0, "damage": -1, "coolDown": 0}']);
  files.push(['enchantments', '{"name": "Ice"}']);
  files.push(['items', '{"name": " "}']);
  files.push(['mobs', '{"name": "zombie", "health": 0, "regenerationRate": -1}']);
  files.push(['events', '{"name": "ambush", "effect": {"name": "heal", "value": -3}}']);
  files.push(['events', '{"name": "rumor", "effect": {"name": "gain_info", "value": 1, "group": "gossip"}}']);
  files.push(['initialPlayer', '{"difficultyCode": 3, "health": 0, "regenerationRate": -1, "respawns": -2}']);
  assert.deepEqual(errors(files), [
    "weapon 'Sword' exists twice",
    'item without name',
    "mob 'zombie' exists twice",
    "event 'ambush' exists twice",
    'difficulty code 3 is used twice',
    'difficulty 3 needs health > 0',
    'difficulty 3 has a negative regenerationRate or enemyDamageMultiplier',
    'difficulty 3 has negative respawns',
    "weapon 'Sword' needs damage >= 0 and coolDown > 0",
    "weapon 'Sword' needs durability > 0 or -1 (unbreakable)",
    "enchantment 'Ice' has no change",
    "mob 'zombie' needs health > 0 and regenerationRate >= 0",
    "event 'ambush' has a negative effect value",
    "event 'rumor' uses group 'gossip', but nothing has this group",
  ]);
});

test('the default difficulty must exist', () => {
  assert.deepEqual(errors(replace('initialPlayer', '{"difficultyCode": 2, "health": 100, "weapon": ["Sword"]}')), [
    'default difficulty 3 is missing',
  ]);
});

test('null lists are empty and null files are errors', () => {
  const catalog = buildCatalog(replace('locations', '{"name": "forest", "possibleEvents": null}'));
  assert.deepEqual(catalog.locations[0].possibleEvents, []);
  assert.throws(() => new CatalogData().addFile('mobs', 'mobs/zombie.json', 'null'), /Empty JSON \(null\) in mobs\/zombie\.json/);
});

test('every file of the game data folder is loaded', () => {
  const data = CatalogData.readDir(DATA_DIR);
  for (const folder of FOLDERS) {
    const count = readdirSync(path.join(DATA_DIR, folder)).filter((name) => name.endsWith('.json')).length;
    assert.equal(data.files[folder].length, count, folder);
  }
  const catalog = Catalog.load(DATA_DIR);
  assert.equal(catalog.boss().name, 'Demon King');
  assert.ok(catalog.regularMobs().length > 0);
  assert.ok(catalog.weapon('DiamondSword'));
  for (const event of catalog.events) {
    assert.ok(KNOWN_EFFECTS.includes(event.effect.name), event.name);
  }
  const codes = catalog.players.map((player) => player.difficultyCode);
  assert.deepEqual(codes, [1, 2, 3, 4, 5], 'sorted by file name');
  for (const code of codes) {
    const player = catalog.newPlayer(code);
    assert.ok(player, `difficulty ${code}`);
    assert.equal(player.health, player.maxHealth);
    assert.ok(player.weapons.length > 0);
  }
  for (const mob of catalog.mobs) {
    assert.equal(mob.health, mob.maxHealth, mob.name);
  }
});

test('access by name returns copies', () => {
  const catalog = Catalog.load(DATA_DIR);
  const first = catalog.weapon('Sword');
  first.wear(50);
  assert.equal(catalog.weapon('Sword').durability, 100);
  assert.equal(catalog.weapon('Laser'), undefined);
  const player = catalog.newPlayer(3);
  player.primaryWeapon.wear(10);
  assert.equal(catalog.newPlayer(3).primaryWeapon.durability, 100);
});

test('broken copies of the data folder are reported together', (t) => {
  const copy = copyOfData();
  t.after(() => copy.remove());
  copy.replace('mobs/zombie.json', 'Stone Axe', 'Stone Axxe');
  copy.replace('locations/forest.json', '"ambush"', '"ambsh"');
  copy.replace('events/ambush.json', 'lose_health', 'lose_helth');
  copy.replace('initialPlayer/3_DoOrDie.json', '"Sword"', '"Swrd"');
  copy.replace('weapons/axe.json', '"Axe"', '"Sword"');
  copy.replace('mobs/chicken.json', '"health": 100', '"health": 0');
  copy.replace('weapons/bow.json', '"durability": 60,', '');
  copy.replace('events/find_treasure.json', '"treasure"', '"treasures"');
  copy.replace('initialPlayer/4_CallMeTerror.json', '"difficultyCode": 4', '"difficultyCode": 3');
  assert.throws(
    () => Catalog.load(copy.dir),
    (error) => {
      for (const expected of [
        'Stone Axxe',
        'ambsh',
        'lose_helth',
        'Swrd',
        "weapon 'Sword' exists twice",
        "mob 'chicken' needs health",
        "weapon 'Bow' needs durability",
        "group 'treasures'",
        'difficulty code 3 is used twice',
      ]) {
        assert.ok(error.message.includes(expected), `${expected} in ${error.message}`);
      }
      return true;
    },
  );
});

test('a typo in a field name names the file and the field', (t) => {
  const copy = copyOfData();
  t.after(() => copy.remove());
  copy.replace('weapons/bow.json', '"damage"', '"damgae"');
  assert.throws(() => Catalog.load(copy.dir), (error) => error.message.includes('bow.json') && error.message.includes('damgae'));
});

test('a syntax error names the line', (t) => {
  const copy = copyOfData();
  t.after(() => copy.remove());
  copy.replace('weapons/sword.json', '"damage": 10.0,', '"damage": 10.0,,');
  assert.throws(() => Catalog.load(copy.dir), (error) => error.message.includes(`sword.json (line 4`));
});

test('a missing boss and null files are reported', (t) => {
  const copy = copyOfData();
  t.after(() => copy.remove());
  rmSync(path.join(copy.dir, 'mobs', 'demon_king.json'));
  assert.throws(() => Catalog.load(copy.dir), /boss/);
  copy.write('mobs/zombie.json', 'null');
  assert.throws(() => Catalog.load(copy.dir), /zombie\.json/);
});

test('a missing folder is reported', () => {
  assert.throws(() => Catalog.load('does-not-exist'), (error) => error instanceof DataError && error.message.includes('does-not-exist'));
});

test('the data folder is searched in the documented order', () => {
  const dirs = defaultDataDirs({ cwd: '/game', packageDir: '/opt/life-game' });
  assert.deepEqual(dirs, [
    path.join('/game', 'resources', 'data'),
    path.join(path.resolve('/opt/life-game'), 'resources', 'data'),
    path.join('/game', 'javascript', 'resources', 'data'),
  ]);
  const packageDir = path.join(DATA_DIR, '..', '..');
  assert.equal(findDataDir({ cwd: packageDir, packageDir: '/does-not-exist' }), path.join(packageDir, 'resources', 'data'));
  assert.equal(findDataDir({ cwd: path.join(packageDir, '..'), packageDir: '/does-not-exist' }), path.join(packageDir, '..', 'javascript', 'resources', 'data'));
  assert.equal(findDataDir({ cwd: '/does-not-exist', packageDir }), path.join(path.resolve(packageDir), 'resources', 'data'));
  assert.ok(findDataDir(), 'found next to the program from any folder');
  assert.equal(loadCatalog().boss().name, 'Demon King');
  assert.equal(loadCatalog(DATA_DIR).players.length, 5);
});
