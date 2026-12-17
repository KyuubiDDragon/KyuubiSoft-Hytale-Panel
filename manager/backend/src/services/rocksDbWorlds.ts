/**
 * Which worlds of a server keep their chunks in RocksDB.
 *
 * Since Hytale 0.8.0 new worlds on a dedicated server default to RocksDB
 * chunk storage. A RocksDB store keeps writing (write-ahead log, flushes,
 * compaction that replaces and deletes files) after `/world save`, so a tar
 * of the running server can copy it half-written or fail because a file
 * vanished while tar read the folder. The server's native /backup holds
 * saving while it packs and is the consistent choice for a running server.
 */
import fs from 'fs';
import path from 'path';
import { isJsonObject } from '../utils/losslessJson.js';
import { getServerContext, worldRoots } from './serverContext.js';

const MAX_CONFIG_BYTES = 1024 * 1024;
const MAX_DEPTH = 3;

function isRocksDbType(value: unknown): boolean {
  return typeof value === 'string' && value.toLowerCase() === 'rocksdb';
}

/**
 * Does a world config select RocksDB chunk storage? `ChunkStorage.Type` is
 * "RocksDb", or the deprecated "Migration" provider reads or writes RocksDB.
 */
export function configUsesRocksDb(config: unknown): boolean {
  if (!isJsonObject(config) || !isJsonObject(config.ChunkStorage)) return false;
  const storage = config.ChunkStorage;
  if (isRocksDbType(storage.Type)) return true;
  if (typeof storage.Type !== 'string' || storage.Type.toLowerCase() !== 'migration') return false;
  const loaders = Array.isArray(storage.Loaders) ? storage.Loaders : [];
  return [...loaders, storage.Saver].some((p) => isJsonObject(p) && isRocksDbType(p.Type));
}

/** A RocksDB database folder holds a CURRENT file next to MANIFEST-<n> files. */
function holdsRocksDb(dir: string, depth = 0): boolean {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return false;
  }
  const files = entries.filter((e) => e.isFile()).map((e) => e.name);
  if (files.includes('CURRENT') && files.some((n) => n.startsWith('MANIFEST-'))) return true;
  if (depth >= MAX_DEPTH) return false;
  return entries
    .filter((e) => e.isDirectory() && !e.isSymbolicLink())
    .some((e) => holdsRocksDb(path.join(dir, e.name), depth + 1));
}

function readConfig(worldDir: string): unknown {
  try {
    const file = path.join(worldDir, 'config.json');
    const st = fs.lstatSync(file);
    if (!st.isFile() || st.size > MAX_CONFIG_BYTES) return null;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

/** Names of the worlds below `roots` that use RocksDB (config or files on disk). */
export function findRocksDbWorldsIn(roots: readonly string[]): string[] {
  const found = new Set<string>();
  for (const root of roots) {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(root, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
      const dir = path.join(root, entry.name);
      if (configUsesRocksDb(readConfig(dir)) || holdsRocksDb(dir)) found.add(entry.name);
    }
  }
  return [...found].sort();
}

/** Names of the server's worlds that use RocksDB; never throws. */
export async function findRocksDbWorlds(serverId?: string): Promise<string[]> {
  try {
    return findRocksDbWorldsIn(worldRoots(await getServerContext(serverId)));
  } catch {
    return [];
  }
}
