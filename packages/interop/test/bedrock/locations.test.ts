import { describe, expect, it } from 'vitest';
import {
  BEDROCK_APPDATA_FOLDER,
  BEDROCK_PREVIEW_APPDATA_FOLDER,
  BEDROCK_STORE_APP_PATH,
  BEDROCK_WORLDS_PATH,
  findBedrockWorldFolders,
} from '../../src/bedrock/locations';
import { MemoryInstallFileSystem } from '../helpers/memory-install-fs';

const APPDATA = '/home/AppData/Roaming';
const LOCAL = '/home/AppData/Local';
const WORLDS = BEDROCK_WORLDS_PATH.join('/');

function world(fs: MemoryInstallFileSystem, path: string): void {
  fs.seed(`${path}/level.dat`, 'x');
  fs.seed(`${path}/db/CURRENT`, 'MANIFEST-000002\n');
}

function machine(): MemoryInstallFileSystem {
  const fs = new MemoryInstallFileSystem();
  const release = `${APPDATA}/${BEDROCK_APPDATA_FOLDER}/Users`;
  world(fs, `${release}/Shared/${WORLDS}/zzz=`);
  world(fs, `${release}/1234567890/${WORLDS}/BbB=`);
  world(fs, `${release}/1234567890/${WORLDS}/AaA=`);
  // Not worlds: no level.dat, no database, a file among the folders.
  fs.seed(`${release}/1234567890/${WORLDS}/NoLevel/db/CURRENT`, 'x');
  fs.seed(`${release}/1234567890/${WORLDS}/NoDb/level.dat`, 'x');
  fs.seed(`${release}/1234567890/${WORLDS}/notes.txt`, 'x');
  // The Preview build, with the folder of users in lower case.
  world(fs, `${APPDATA}/${BEDROCK_PREVIEW_APPDATA_FOLDER}/users/Shared/${WORLDS}/Pre=`);
  world(fs, `${LOCAL}/${BEDROCK_STORE_APP_PATH.join('/')}/${WORLDS}/Old=`);
  return fs;
}

const ENV = { platform: 'win32', appData: APPDATA, localAppData: LOCAL };

describe('bedrock/locations', () => {
  it('lists the world folders in order: each user of the game, the Preview build, the Store app', async () => {
    const found = await findBedrockWorldFolders(ENV, machine());
    expect(found.map((entry) => `${entry.install}/${entry.user}/${entry.folder}`)).toEqual([
      'release/1234567890/AaA=',
      'release/1234567890/BbB=',
      'release/Shared/zzz=',
      'preview/Shared/Pre=',
      'store-app/null/Old=',
    ]);
    expect(found[0]?.path).toBe(
      `${APPDATA}/${BEDROCK_APPDATA_FOLDER}/Users/1234567890/${WORLDS}/AaA=`,
    );
    expect(found[4]?.path).toBe(`${LOCAL}/${BEDROCK_STORE_APP_PATH.join('/')}/${WORLDS}/Old=`);
  });

  it('lists nothing on another system, and only what the given folders hold', async () => {
    const fs = machine();
    expect(await findBedrockWorldFolders({ ...ENV, platform: 'linux' }, fs)).toEqual([]);
    expect(await findBedrockWorldFolders({ ...ENV, platform: 'darwin' }, fs)).toEqual([]);
    expect(await findBedrockWorldFolders({ platform: 'win32' }, fs)).toEqual([]);
    expect(
      await findBedrockWorldFolders({ platform: 'win32', appData: '', localAppData: '' }, fs),
    ).toEqual([]);
    const onlyLocal = await findBedrockWorldFolders({ platform: 'win32', localAppData: LOCAL }, fs);
    expect(onlyLocal.map((entry) => entry.install)).toEqual(['store-app']);
    expect(await findBedrockWorldFolders(ENV, new MemoryInstallFileSystem())).toEqual([]);
  });

  it('only reads, and never throws when the machine will not answer', async () => {
    const fs = machine();
    await findBedrockWorldFolders(ENV, fs);
    expect(fs.log).toEqual([]);
    const failing = {
      exists: () => Promise.reject(new Error('EACCES')),
      readDir: () => Promise.reject(new Error('EACCES')),
    };
    expect(await findBedrockWorldFolders(ENV, failing)).toEqual([]);
    const half = {
      exists: () => Promise.reject(new Error('EACCES')),
      readDir: (path: string) => fs.readDir(path),
    };
    expect(await findBedrockWorldFolders(ENV, half)).toEqual([]);
  });
});
