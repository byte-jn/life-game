// @ts-check
/**
 * The reference random generator (a 48-bit linear congruential generator),
 * with the same methods as {@link import('./rng.js').Random}. The stored
 * reference games in `test-helpers/reference-games/` and the reference
 * balance table were made with it, so a game created with it replays them
 * exactly. Used by the tests and by `bin/simulate.js --reference-random`;
 * the game itself uses the faster Random.
 */

const MULTIPLIER = 0x5deece66dn;
const MASK = (1n << 48n) - 1n;

export class ReferenceRandom {
  /** @param {bigint | number} seed */
  constructor(seed) {
    /** @private */
    this.seed = (BigInt(seed) ^ MULTIPLIER) & MASK;
  }

  /**
   * @param {number} bits
   * @returns {number} the next `bits` random bits as a signed 32 bit integer
   */
  next(bits) {
    this.seed = (this.seed * MULTIPLIER + 0xbn) & MASK;
    return Number(BigInt.asIntN(32, this.seed >> BigInt(48 - bits)));
  }

  /** @returns {number} uniform double in [0, 1) with 53 random bits */
  nextDouble() {
    return (this.next(26) * 2 ** 27 + this.next(27)) * 2 ** -53;
  }

  /**
   * @param {number} bound positive int
   * @returns {number} uniform integer in [0, bound)
   */
  nextInt(bound) {
    if (!Number.isInteger(bound) || bound <= 0 || bound > 2 ** 31 - 1) {
      throw new RangeError(`bound must be a positive int, got ${bound}`);
    }
    if ((bound & -bound) === bound) {
      return Number((BigInt(bound) * BigInt(this.next(31))) >> 31n);
    }
    for (;;) {
      const bits = this.next(31);
      const value = bits % bound;
      // reject the values whose 32 bit sum overflows (modulo bias)
      if (((bits - value + (bound - 1)) | 0) >= 0) {
        return value;
      }
    }
  }

  /**
   * @template T
   * @param {readonly T[]} list non-empty
   * @returns {T}
   */
  pick(list) {
    return list[this.nextInt(list.length)];
  }
}
