// Shared helpers of the tests (outside of test/, so node --test does not run it).
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Catalog, CatalogData } from '../src/catalog.js';

/** The data folder shared with the Java version. */
export const DATA_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'java', 'resources', 'data');

/**
 * Catalog from in-memory files.
 * @param {[string, string][]} files (folder, JSON text)
 * @returns {Catalog}
 */
export function buildCatalog(files) {
  const data = new CatalogData();
  files.forEach(([folder, json], index) => data.addFile(folder, `${folder}/${index}.json`, json));
  return Catalog.fromData(data);
}

/** Collects everything written to it. */
export class Sink {
  constructor() {
    this.text = '';
  }

  /** @param {string} chunk */
  write(chunk) {
    this.text += chunk;
    return true;
  }
}

/**
 * Copies the shared data folder to a temporary folder for tests that break files.
 * @returns {{ dir: string, replace(file: string, from: string, to: string): void, write(file: string, text: string): void, remove(): void }}
 */
export function copyOfData() {
  const root = mkdtempSync(path.join(tmpdir(), 'life-game-'));
  const dir = path.join(root, 'data');
  cpSync(DATA_DIR, dir, { recursive: true });
  return {
    dir,
    replace(file, from, to) {
      const target = path.join(dir, file);
      const text = readFileSync(target, 'utf8');
      if (!text.includes(from)) {
        throw new Error(`'${from}' not found in ${file}`);
      }
      writeFileSync(target, text.replace(from, to));
    },
    write(file, text) {
      writeFileSync(path.join(dir, file), text);
    },
    remove() {
      rmSync(root, { recursive: true, force: true });
    },
  };
}
