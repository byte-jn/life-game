// @ts-check
/**
 * The generator of `java.util.Random` (48 bit linear congruential generator),
 * with the same methods as {@link import('./rng.js').Random}. A game created
 * with it draws the same numbers as the Java version with the same seed and
 * so replays the Java game exactly. Used by the tests and by
 * `bin/simulate.js --java-random`; the game itself uses the faster Random.
 */

const MULTIPLIER = 0x5deece66dn;
const MASK = (1n << 48n) - 1n;

export class JavaRandom {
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

  /** @returns {number} like `Random.nextDouble()` */
  nextDouble() {
    return (this.next(26) * 2 ** 27 + this.next(27)) * 2 ** -53;
  }

  /**
   * @param {number} bound positive int
   * @returns {number} like `Random.nextInt(bound)`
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
      // Java rejects the values whose int sum overflows (modulo bias)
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
