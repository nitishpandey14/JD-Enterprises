import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

let loaded = false;

/**
 * Loads `.env` from the current directory and, if absent or running inside a
 * workspace subdirectory (`apps/*` or `packages/*`), walks up to the monorepo root `.env`.
 * Existing process environment variables are never overwritten.
 */
export function loadWorkspaceEnv(): void {
  if (loaded || process.env.VITEST === 'true') {
    return;
  }
  loaded = true;

  const candidates = new Set<string>();
  const searchStarts = [process.cwd(), path.dirname(fileURLToPath(import.meta.url))];

  for (const startDir of searchStarts) {
    let dir = path.resolve(startDir);
    for (let depth = 0; depth < 6; depth += 1) {
      candidates.add(path.join(dir, '.env'));
      const parent = path.dirname(dir);
      if (parent === dir) {
        break;
      }
      dir = parent;
    }
  }

  for (const envPath of candidates) {
    if (fs.existsSync(envPath)) {
      dotenv.config({ path: envPath, override: false });
    }
  }
}
