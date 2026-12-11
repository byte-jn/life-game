import { test } from 'node:test';
import assert from 'node:assert/strict';

import { Random } from '../src/rng.js';

function sequence(seed, count = 20) {
  const random = new Random(seed);
  return Array.from({ length: count }, () => random.nextU32());
}

test('the same seed gives the same numbers', () => {
  assert.deepEqual(sequence(42), sequence(42));
  assert.deepEqual(sequence(42n), sequence(42));
});

test('different seeds give different numbers', () => {
  assert.notDeepEqual(sequence(1), sequence(2));
  assert.notDeepEqual(sequence(-1), sequence(1));
  assert.notDeepEqual(sequence(0), sequence(1));
});

test('64 bit seeds use all bits', () => {
  assert.notDeepEqual(sequence(2n ** 40n), sequence(2n ** 40n + 1n));
  assert.deepEqual(sequence(-1n), sequence(2n ** 64n - 1n), 'two\'s complement');
  assert.notDeepEqual(sequence(-(2n ** 63n)), sequence(2n ** 63n - 1n));
});

test('known values stay stable', () => {
  // xoshiro128** reference vector for the state {1, 2, 3, 4}
  const reference = new Random(0);
  reference.state.set([1, 2, 3, 4]);
  assert.deepEqual(
    [reference.nextU32(), reference.nextU32(), reference.nextU32(), reference.nextU32()],
    [11520, 0, 5927040, 70819200],
  );
  // SplitMix64 seeding: a change here would change every seeded game
  assert.deepEqual(sequence(1, 3), [1695105466, 1423115009, 634581793]);
});

test('nextDouble is in [0, 1) and roughly uniform', () => {
  const random = new Random(7);
  let sum = 0;
  const buckets = new Array(10).fill(0);
  for (let i = 0; i < 100_000; i++) {
    const value = random.nextDouble();
    assert.ok(value >= 0 && value < 1, String(value));
    sum += value;
    buckets[Math.floor(value * 10)]++;
  }
  assert.ok(Math.abs(sum / 100_000 - 0.5) < 0.01, `mean ${sum / 100_000}`);
  for (const count of buckets) {
    assert.ok(count > 9_000 && count < 11_000, `bucket ${count}`);
  }
});

test('nextInt stays in range and hits every value', () => {
  const random = new Random(3);
  const seen = new Set();
  for (let i = 0; i < 10_000; i++) {
    const value = random.nextInt(7);
    assert.ok(Number.isInteger(value) && value >= 0 && value < 7);
    seen.add(value);
  }
  assert.equal(seen.size, 7);
  assert.equal(random.nextInt(1), 0);
  assert.ok(random.nextInt(2 ** 32) < 2 ** 32);
});

test('nextInt rejects invalid bounds', () => {
  const random = new Random(3);
  assert.throws(() => random.nextInt(0), RangeError);
  assert.throws(() => random.nextInt(1.5), RangeError);
  assert.throws(() => random.nextInt(2 ** 33), RangeError);
});

test('pick and fromEntropy', () => {
  const random = Random.fromEntropy();
  assert.ok(['a', 'b'].includes(random.pick(['a', 'b'])));
});
