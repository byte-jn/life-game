// @ts-check
/**
 * Seeded random number generator: xoshiro128** (32 bit state words), seeded
 * with SplitMix64 from a 64 bit seed. Every random number of a game comes
 * from one instance, so a seed replays the same game.
 */

import { randomBytes } from 'node:crypto';

const MASK64 = (1n << 64n) - 1n;
const TWO_POW_32 = 0x1_0000_0000;
const TWO_POW_53 = 2 ** 53;

/**
 * @param {number} value 32 bit value
 * @param {number} shift
 * @returns {number}
 */
function rotl(value, shift) {
  return ((value << shift) | (value >>> (32 - shift))) >>> 0;
}

/**
 * What the game needs from a random number generator; implemented by
 * {@link Random} and by `ReferenceRandom`.
 * @typedef {object} RandomSource
 * @property {() => number} nextDouble uniform double in [0, 1)
 * @property {(bound: number) => number} nextInt uniform integer in [0, bound)
 * @property {<T>(list: readonly T[]) => T} pick random entry of a non-empty array
 */

export class Random {
  /**
   * @param {bigint | number} seed any integer; negative seeds use their 64 bit two's complement
   */
  constructor(seed) {
    let state = BigInt.asUintN(64, BigInt(seed));
    const splitMix64 = () => {
      state = (state + 0x9e3779b97f4a7c15n) & MASK64;
      let z = state;
      z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK64;
      z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & MASK64;
      return z ^ (z >> 31n);
    };
    const a = splitMix64();
    const b = splitMix64();
    /** @type {Uint32Array} */
    this.state = new Uint32Array([
      Number(a & 0xffffffffn),
      Number(a >> 32n),
      Number(b & 0xffffffffn),
      Number(b >> 32n),
    ]);
    if (this.state.every((word) => word === 0)) {
      this.state[0] = 1; // xoshiro must not start with an all zero state
    }
  }

  /**
   * Generator with a seed from the operating system.
   * @returns {Random}
   */
  static fromEntropy() {
    return new Random(randomBytes(8).readBigInt64LE());
  }

  /**
   * Next unsigned 32 bit integer.
   * @returns {number}
   */
  nextU32() {
    const s = this.state;
    const result = Math.imul(rotl(Math.imul(s[1], 5) >>> 0, 7), 9) >>> 0;
    const t = (s[1] << 9) >>> 0;
    s[2] ^= s[0];
    s[3] ^= s[1];
    s[1] ^= s[2];
    s[0] ^= s[3];
    s[2] ^= t;
    s[3] = rotl(s[3], 11);
    return result;
  }

  /**
   * Uniform double in [0, 1) with 53 random bits.
   * @returns {number}
   */
  nextDouble() {
    const high = this.nextU32() >>> 5; // 27 bits
    const low = this.nextU32() >>> 6; // 26 bits
    return (high * 67108864 + low) / TWO_POW_53;
  }

  /**
   * Uniform integer in [0, bound), without modulo bias.
   * @param {number} bound integer between 1 and 2^32
   * @returns {number}
   */
  nextInt(bound) {
    if (!Number.isInteger(bound) || bound <= 0 || bound > TWO_POW_32) {
      throw new RangeError(`bound must be an integer in 1..2^32, got ${bound}`);
    }
    const limit = TWO_POW_32 - (TWO_POW_32 % bound);
    for (;;) {
      const value = this.nextU32();
      if (value < limit) {
        return value % bound;
      }
    }
  }

  /**
   * Random entry of a non-empty array.
   * @template T
   * @param {readonly T[]} list
   * @returns {T}
   */
  pick(list) {
    return list[this.nextInt(list.length)];
  }
}
