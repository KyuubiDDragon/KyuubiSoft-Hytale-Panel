/**
 * Which CurseForge file the panel installs or offers as an update. Since
 * Hytale 0.8.0 only files tagged with the server's major.minor game version
 * count, like in the game's own mod browser.
 */
import { describe, it, expect } from 'vitest';
import { majorMinor, pickFileForServer, type CurseForgeFile } from './curseforge.js';

function file(id: number, releaseType: 1 | 2 | 3, gameVersions: string[]): CurseForgeFile {
  return {
    id,
    gameId: 1,
    modId: 1,
    isAvailable: true,
    displayName: `file-${id}`,
    fileName: `file-${id}.jar`,
    releaseType,
    fileStatus: 4,
    hashes: [],
    fileDate: new Date(2026, 11, id).toISOString(),
    fileLength: 1,
    fileFingerprint: 0,
    downloadCount: 0,
    downloadUrl: null,
    gameVersions,
  };
}

describe('majorMinor', () => {
  it('reduces versions to major.minor', () => {
    expect(majorMinor('0.8.0')).toBe('0.8');
    expect(majorMinor('v0.8')).toBe('0.8');
    expect(majorMinor('0.8.0-pre1')).toBe('0.8');
    expect(majorMinor('Early Access')).toBeNull();
    expect(majorMinor(null)).toBeNull();
  });
});

describe('pickFileForServer', () => {
  const files = [
    file(5, 2, ['0.8']), // newest, beta for 0.8
    file(4, 1, ['0.7']), // release for 0.7
    file(3, 1, []), // untagged
    file(2, 1, ['0.8.0']), // release for 0.8
  ];

  it('takes the newest release tagged for the server version', () => {
    expect(pickFileForServer(files, '0.8.0')?.id).toBe(2);
  });

  it('falls back to a beta tagged for the server when there is no release', () => {
    expect(pickFileForServer([files[0], files[1]], '0.8.0')?.id).toBe(5);
  });

  it('never counts untagged files or files of another version', () => {
    expect(pickFileForServer([files[1], files[2]], '0.8.0')).toBeNull();
  });

  it('keeps the old behaviour when the server version is unknown', () => {
    expect(pickFileForServer(files, null)?.id).toBe(4);
  });

  it('respects the release type limit of an update', () => {
    expect(pickFileForServer([files[0]], '0.8.0', 1)).toBeNull();
  });
});
