// @ts-check
/** Text output of the game: anything with a `write(text)` method, e.g. `process.stdout`. */

/**
 * @typedef {object} Output
 * @property {(text: string) => unknown} write
 */

/** Output that drops everything (simulation). @type {Output} */
export const NULL_OUTPUT = Object.freeze({ write: () => true });

/**
 * Writes the text and a line break.
 * @param {Output} out
 * @param {string} [text]
 */
export function println(out, text = '') {
  out.write(`${text}\n`);
}
