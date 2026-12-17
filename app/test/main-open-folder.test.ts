import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createNodePlatform, type NativeDialogs } from '../src/main/platform/node-platform';

// ADR 0159 F10 (B1500): Share my mod's Where is it? opens the folder of a Both mod's two files,
// and main opens only a folder MSM has just saved to.

let temp: string;
let opened: string[];
let dialogs: NativeDialogs;

const platform = (openPath?: (path: string) => Promise<string>) =>
  createNodePlatform({
    info: async () => ({ version: '0', electron: '0', platform: 'test' }),
    dialogs,
    showItemInFolder: () => undefined,
    resizePng: (png) => png,
    msmHome: join(temp, 'msm-home'),
    installEnv: { platform: 'linux', home: join(temp, 'home') },
    openPath:
      openPath ??
      (async (path) => {
        opened.push(path);
        return '';
      }),
  });

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-open-folder-'));
  opened = [];
  dialogs = {
    pickDirectory: async () => null,
    confirmDiscard: async () => true,
    openFiles: async () => [],
    saveFilePath: async () => null,
  };
});

afterEach(async () => {
  await rm(temp, { recursive: true, force: true });
});

/** Saves a file through the save dialog, as Share my mod's export does. */
async function save(p: ReturnType<typeof platform>, path: string): Promise<void> {
  dialogs.saveFilePath = async () => path;
  await p.dialogs.saveFile({ title: 'Save', defaultName: 'x.jar', data: new Uint8Array([1]) });
}

describe('main opens a folder', () => {
  it('opens the folder MSM has just saved both files to', async () => {
    const p = platform();
    const out = join(temp, 'exports');
    await save(p, join(out, 'ruby+fabric.jar'));
    await save(p, join(out, 'ruby+neoforge.jar'));
    await p.shell.openFolder?.(out);
    expect(opened).toEqual([out]);
  });

  it('refuses a folder MSM did not write to', async () => {
    const p = platform();
    const elsewhere = join(temp, 'elsewhere');
    await mkdir(elsewhere);
    await expect(p.shell.openFolder?.(elsewhere)).rejects.toThrow(/not a folder MCSuperMods/);
    await save(p, join(temp, 'exports', 'ruby.jar'));
    // Neither another folder nor a parent or child of the saved one.
    await expect(p.shell.openFolder?.(elsewhere)).rejects.toThrow(/not a folder MCSuperMods/);
    await expect(p.shell.openFolder?.(temp)).rejects.toThrow(/not a folder MCSuperMods/);
    await expect(p.shell.openFolder?.(join(temp, 'exports', 'ruby.jar'))).rejects.toThrow(
      /not a folder MCSuperMods/,
    );
    await expect(p.shell.openFolder?.('exports')).rejects.toThrow(/absolute/);
    expect(opened).toEqual([]);
  });

  it('opens the last export folder too', async () => {
    const p = platform();
    const out = join(temp, 'packs');
    await mkdir(out);
    dialogs.pickDirectory = async () => out;
    expect(await p.exports.pickFolder('Export')).toBe(out);
    await p.exports.writeFiles(out, [{ name: 'demo-data.zip', data: new Uint8Array([9]) }]);
    await p.shell.openFolder?.(out);
    expect(opened).toEqual([out]);
  });

  it("says the file manager's own failure", async () => {
    const p = platform(async () => 'No application knows this folder.');
    const out = join(temp, 'exports');
    await save(p, join(out, 'ruby.jar'));
    await expect(p.shell.openFolder?.(out)).rejects.toThrow(/No application knows this folder\./);
  });
});
