// @ts-check
/** Errors of the game. The command line prints them as `Error: <message>`. */

/** Game data (JSON files) cannot be loaded or is inconsistent. */
export class DataError extends Error {
  /**
   * @param {string} message
   * @param {{ cause?: unknown, problems?: string[] }} [options]
   */
  constructor(message, options = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = 'DataError';
    /** All problems of an invalid data set (empty for other errors). */
    this.problems = options.problems ?? [];
  }

  /**
   * One error that lists all problems found by the validation.
   * @param {string[]} problems
   * @returns {DataError}
   */
  static invalidData(problems) {
    return new DataError(`Invalid game data:\n  - ${problems.join('\n  - ')}`, { problems });
  }
}

/** A setting of the game is wrong, e.g. an unknown difficulty or command line option. */
export class UsageError extends Error {
  /** @param {string} message */
  constructor(message) {
    super(message);
    this.name = 'UsageError';
  }
}
