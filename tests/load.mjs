// Loads the game from the repository's files, for the tests and the simulator.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { loadGame } from '../src/load.js';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const read = (p) => readFile(join(ROOT, p), 'utf8');
export const load = (overrides = {}) => loadGame(read, overrides);
