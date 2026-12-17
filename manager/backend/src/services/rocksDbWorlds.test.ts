import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { configUsesRocksDb, findRocksDbWorldsIn } from './rocksDbWorlds.js';

describe('configUsesRocksDb', () => {
  it('detects RocksDB and Migration providers that use it', () => {
    expect(configUsesRocksDb({ ChunkStorage: { Type: 'RocksDb' } })).toBe(true);
    expect(
      configUsesRocksDb({
        ChunkStorage: {
          Type: 'Migration',
          Loaders: [{ Type: 'Hytale' }],
          Saver: { Type: 'RocksDb' },
        },
      }),
    ).toBe(true);
    expect(configUsesRocksDb({ ChunkStorage: { Type: 'Hytale' } })).toBe(false);
    expect(configUsesRocksDb({})).toBe(false);
    expect(configUsesRocksDb(null)).toBe(false);
  });
});

describe('findRocksDbWorldsIn', () => {
  let root: string;
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'rocks-'));
  });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  function world(name: string, config: unknown, files: string[] = []): void {
    const dir = path.join(root, name);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(config));
    for (const f of files) {
      fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
      fs.writeFileSync(path.join(dir, f), '');
    }
  }

  it('finds worlds by config and by RocksDB files on disk', () => {
    world('a', { ChunkStorage: { Type: 'RocksDb' } });
    world('b', { ChunkStorage: { Type: 'Hytale' } }, ['chunks/region.bin']);
    world('c', {}, ['chunks/CURRENT', 'chunks/MANIFEST-000005']);
    expect(findRocksDbWorldsIn([root, path.join(root, 'missing')])).toEqual(['a', 'c']);
  });
});
