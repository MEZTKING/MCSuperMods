import { describe, expect, it } from 'vitest';
import {
  BEDROCK_APPDATA_FOLDER,
  BEDROCK_NOT_FOUND_SENTENCE,
  BEDROCK_PREVIEW_APPDATA_FOLDER,
  BEDROCK_STORE_APP_PATH,
  BEDROCK_UPDATE_SENTENCE,
  bedrockDevFoldersIn,
  findBedrockDevFolders,
  pickBedrockDevFolders,
} from '../../src/bedrock/locations';
import { MemoryInstallFileSystem } from '../helpers/memory-install-fs';

const APPDATA = '/home/AppData/Roaming';
const LOCAL = '/home/AppData/Local';
const ENV = { platform: 'win32', appData: APPDATA, localAppData: LOCAL };
const RELEASE = `${APPDATA}/${BEDROCK_APPDATA_FOLDER}`;
const PREVIEW = `${APPDATA}/${BEDROCK_PREVIEW_APPDATA_FOLDER}`;
const STORE = `${LOCAL}/${BEDROCK_STORE_APP_PATH.join('/')}/games/com.mojang`;

function machine(installs: { release?: boolean; preview?: boolean; store?: boolean }) {
  const fs = new MemoryInstallFileSystem();
  // Microsoft writes the shared user folder in lower case; matched without case.
  if (installs.release === true) fs.seed(`${RELEASE}/Users/shared/games/com.mojang/x.txt`, 'x');
  if (installs.preview === true) fs.seed(`${PREVIEW}/users/Shared/games/com.mojang/x.txt`, 'x');
  if (installs.store === true) fs.seed(`${STORE}/x.txt`, 'x');
  return fs;
}

describe('bedrock/locations: development pack folders', () => {
  it('finds release and Preview together, release first, with their folders and logs', async () => {
    const found = await findBedrockDevFolders(ENV, machine({ release: true, preview: true }));
    expect(found.map((one) => one.install)).toEqual(['release', 'preview']);
    expect(found[0]).toEqual({
      install: 'release',
      comMojang: `${RELEASE}/Users/shared/games/com.mojang`,
      behaviour: `${RELEASE}/Users/shared/games/com.mojang/development_behavior_packs`,
      resources: `${RELEASE}/Users/shared/games/com.mojang/development_resource_packs`,
      logs: `${RELEASE}/logs`,
      writable: true,
    });
    expect(found[1]?.behaviour).toBe(
      `${PREVIEW}/users/Shared/games/com.mojang/development_behavior_packs`,
    );
    const choice = pickBedrockDevFolders(found);
    expect(choice.kind === 'found' && choice.folders.install).toBe('release');
  });

  it('finds each install alone, or none', async () => {
    for (const [installs, kinds] of [
      [{ release: true }, ['release']],
      [{ preview: true }, ['preview']],
      [{ store: true }, ['store-app']],
      [{}, []],
      [{ preview: true, store: true }, ['preview', 'store-app']],
    ] as const) {
      const found = await findBedrockDevFolders(ENV, machine(installs));
      expect(found.map((one) => one.install)).toEqual(kinds);
    }
    const preview = pickBedrockDevFolders(
      await findBedrockDevFolders(ENV, machine({ preview: true, store: true })),
    );
    expect(preview.kind === 'found' && preview.folders.install).toBe('preview');
  });

  it('finds the Store app game alone and never offers it for writing', async () => {
    const found = await findBedrockDevFolders(ENV, machine({ store: true }));
    expect(found[0]).toMatchObject({ install: 'store-app', logs: null, writable: false });
    expect(pickBedrockDevFolders(found)).toEqual({
      kind: 'update-bedrock',
      folders: found[0],
      message: BEDROCK_UPDATE_SENTENCE,
    });
    expect(pickBedrockDevFolders([])).toEqual({
      kind: 'none',
      message: BEDROCK_NOT_FOUND_SENTENCE,
    });
  });

  it('needs the shared user and com.mojang, reads only, and finds nothing on other systems', async () => {
    const fs = new MemoryInstallFileSystem();
    fs.seed(`${RELEASE}/Users/1234567890/games/com.mojang/x.txt`, 'x');
    fs.seed(`${PREVIEW}/Users/Shared/other.txt`, 'x');
    expect(await findBedrockDevFolders(ENV, fs)).toEqual([]);
    const both = machine({ release: true, preview: true, store: true });
    expect(await findBedrockDevFolders({ ...ENV, platform: 'linux' }, both)).toEqual([]);
    await findBedrockDevFolders(ENV, both);
    expect(both.log).toEqual([]);
    const failing = {
      exists: () => Promise.reject(new Error('EACCES')),
      readDir: () => Promise.reject(new Error('EACCES')),
    };
    expect(await findBedrockDevFolders(ENV, failing)).toEqual([]);
  });

  it('gives the two folders of a folder the user chose', () => {
    expect(bedrockDevFoldersIn('C:\\Games\\com.mojang')).toEqual({
      install: null,
      comMojang: 'C:\\Games\\com.mojang',
      behaviour: 'C:\\Games\\com.mojang/development_behavior_packs',
      resources: 'C:\\Games\\com.mojang/development_resource_packs',
      logs: null,
      writable: true,
    });
  });
});
