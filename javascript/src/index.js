// @ts-check
/** Public API of the package. */

export * as rules from './rules.js';
export { Random } from './rng.js';
export { ReferenceRandom } from './reference-random.js';
export { DataError, UsageError } from './errors.js';
export * from './model.js';
export { Catalog, CatalogData, FOLDERS, defaultDataDirs, findDataDir, loadCatalog, parseEntity } from './catalog.js';
export * as battle from './battle.js';
export * as effects from './effects.js';
export { Console } from './console.js';
export { Game, GameOutcome, gameOptions, outcomeText } from './game.js';
export { NULL_OUTPUT, println } from './output.js';
export { USAGE, main, parseArgs } from './cli.js';
