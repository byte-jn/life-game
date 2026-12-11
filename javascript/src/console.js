// @ts-check
/**
 * Line based console input. End of input (EOF) is reported as `null`, so
 * callers can fall back to a default value. The input is only read when a
 * question is asked, so games with --difficulty and --name never touch stdin.
 */

import readline from 'node:readline';
import { Readable } from 'node:stream';

import { println } from './output.js';

const INT_PATTERN = /^[+-]?\d+$/;

export class Console {
  /**
   * @param {NodeJS.ReadableStream | null} input null for no input at all
   */
  constructor(input) {
    /** @private */
    this.input = input;
    /** @private @type {readline.Interface | null} */
    this.reader = null;
    /** @private @type {string[]} */
    this.lines = [];
    /** @private @type {((line: string | null) => void)[]} */
    this.waiting = [];
    /** @private */
    this.closed = input === null;
    /** True once the end of input was reached. */
    this.eof = input === null;
  }

  /** @returns {Console} console on standard input */
  static stdin() {
    return new Console(process.stdin);
  }

  /** @returns {Console} console without input: every read returns null */
  static empty() {
    return new Console(null);
  }

  /**
   * @param {string} text
   * @returns {Console} console that reads the given text
   */
  static fromString(text) {
    return new Console(Readable.from([text]));
  }

  /** @private */
  start() {
    if (this.reader || this.closed || !this.input) {
      return;
    }
    this.reader = readline.createInterface({ input: this.input, terminal: false, crlfDelay: Infinity });
    this.reader.on('line', (line) => {
      const next = this.waiting.shift();
      if (next) {
        next(line);
      } else {
        this.lines.push(line);
      }
    });
    this.reader.on('close', () => {
      this.closed = true;
      for (const next of this.waiting.splice(0)) {
        next(null);
      }
    });
  }

  /**
   * Prints the prompt (if not empty) and reads one line.
   * @param {string} prompt
   * @param {import('./output.js').Output} out
   * @returns {Promise<string | null>} the trimmed line, or null at end of input
   */
  async readLine(prompt, out) {
    if (prompt) {
      println(out, prompt);
    }
    if (this.eof) {
      return null;
    }
    this.start();
    const buffered = this.lines.shift();
    /** @type {string | null} */
    const line =
      buffered !== undefined
        ? buffered
        : this.closed
          ? null
          : await new Promise((resolve) => this.waiting.push(resolve));
    if (line === null) {
      this.eof = true;
      return null;
    }
    return line.trim();
  }

  /**
   * Reads an integer, asking again on invalid input.
   * @param {string} prompt
   * @param {import('./output.js').Output} out
   * @returns {Promise<number | null>} the number, or null at end of input
   */
  async readInt(prompt, out) {
    let message = prompt;
    for (;;) {
      const line = await this.readLine(message, out);
      if (line === null) {
        return null;
      }
      const number = INT_PATTERN.test(line) ? Number(line) : NaN;
      if (Number.isSafeInteger(number) && number >= -(2 ** 31) && number < 2 ** 31) {
        return number;
      }
      message = 'Please enter a number:';
    }
  }

  /** Stops reading, so the input does not keep the program alive. */
  close() {
    this.reader?.close();
    this.reader = null;
    this.closed = true;
    if (this.input && 'pause' in this.input && typeof this.input.pause === 'function') {
      this.input.pause();
    }
  }
}
