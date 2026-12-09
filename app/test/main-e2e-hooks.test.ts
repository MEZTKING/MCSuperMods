import { createHash } from 'node:crypto';
import { delimiter } from 'node:path';
import type { ConvertCommand } from '@msm/interop';
import { describe, expect, it } from 'vitest';
import {
  applyE2eHooks,
  E2E_CONVERTER_JAR,
  e2eConverterDeps,
  readE2eCatalogue,
  readE2eConverter,
  readE2eHooks,
  readE2eNewInstall,
  readE2eRuntimeDir,
} from '../src/main/e2e-hooks';
import type { NativeDialogs } from '../src/main/platform/node-platform';

const native: NativeDialogs = {
  pickDirectory: async () => '/native',
  pickExportFolder: async () => '/native/exports',
  confirmDiscard: async () => false,
  openFiles: async () => ['/native/a.png'],
  saveFilePath: async () => '/native/out.zip',
};

describe('e2e hooks', () => {
  it('are off unless MSM_E2E_PROJECT_DIR is set', () => {
    expect(readE2eHooks({})).toBeNull();
    expect(applyE2eHooks(native, null)).toBe(native);
  });

  it('replace every dialog', async () => {
    const hooks = readE2eHooks({
      MSM_E2E_PROJECT_DIR: '/e2e/project',
      MSM_E2E_OUT_DIR: '/e2e/out',
      MSM_E2E_PICK_FILES: ['/e2e/a.png', '/e2e/b.png'].join(delimiter),
      MSM_E2E_MODPACK_DIR: '/e2e/pack',
    });
    expect(hooks).toEqual({
      projectDir: '/e2e/project',
      outDir: '/e2e/out',
      pickFiles: ['/e2e/a.png', '/e2e/b.png'],
      modpackDir: '/e2e/pack',
    });
    const dialogs = applyE2eHooks(native, hooks);
    expect(await dialogs.pickDirectory({ title: 'x', mustBeEmpty: true })).toBe('/e2e/project');
    expect(
      await dialogs.pickDirectory({
        title: 'Choose an empty folder for the modpack',
        mustBeEmpty: true,
      }),
    ).toBe('/e2e/pack');
    expect(await dialogs.pickExportFolder?.({ title: 'x' })).toBe('/e2e/out');
    expect(await dialogs.confirmDiscard('?')).toBe(true);
    expect(await dialogs.openFiles({ title: 'x' })).toEqual(['/e2e/a.png', '/e2e/b.png']);
    expect(await dialogs.saveFilePath({ title: 'x', defaultName: 'pack.zip' })).toMatch(
      /e2e[/\\]out[/\\]pack\.zip$/,
    );
  });

  it('cancel saving without an out dir and reject relative paths', async () => {
    const dialogs = applyE2eHooks(native, readE2eHooks({ MSM_E2E_PROJECT_DIR: '/e2e/p' }));
    expect(await dialogs.saveFilePath({ title: 'x', defaultName: 'pack.zip' })).toBeNull();
    expect(await dialogs.pickExportFolder?.({ title: 'x' })).toBeNull();
    expect(await dialogs.openFiles({ title: 'x' })).toEqual([]);
    expect(() => readE2eHooks({ MSM_E2E_PROJECT_DIR: 'relative' })).toThrow(/absolute/);
    expect(() => readE2eHooks({ MSM_E2E_PROJECT_DIR: '/p', MSM_E2E_PICK_FILES: 'a.png' })).toThrow(
      /absolute/,
    );
  });

  it('read the runtime folder and the new-install switch (B379)', () => {
    expect(readE2eRuntimeDir({})).toBeNull();
    expect(readE2eRuntimeDir({ MSM_E2E_RUNTIME_DIR: '' })).toBeNull();
    expect(readE2eRuntimeDir({ MSM_E2E_RUNTIME_DIR: '/e2e/runtime' })).toBe('/e2e/runtime');
    expect(() => readE2eRuntimeDir({ MSM_E2E_RUNTIME_DIR: 'runtime' })).toThrow(/absolute/);
    expect(readE2eNewInstall({})).toBe(false);
    expect(readE2eNewInstall({ MSM_E2E_NEW_INSTALL: '0' })).toBe(false);
    expect(readE2eNewInstall({ MSM_E2E_NEW_INSTALL: '1' })).toBe(true);
  });

  it('point the catalogue at a local server only in e2e mode (B862)', async () => {
    const key = Buffer.alloc(32, 7).toString('base64');
    const files: Record<string, string> = {
      '/e2e/catalogue.json': JSON.stringify({
        baseUrl: 'https://plugin.test:4443/plugins/',
        hosts: ['plugin.test'],
        publicKey: key,
        caFile: '/e2e/cert.pem',
      }),
      '/e2e/cert.pem': 'CERT',
    };
    const read = (path: string): string => {
      const text = files[path];
      if (text === undefined) throw new Error(`No file ${path}`);
      return text;
    };
    // Without e2e mode the variable is ignored.
    expect(readE2eCatalogue({ MSM_E2E_CATALOGUE: '/e2e/catalogue.json' }, read)).toBeNull();
    expect(readE2eCatalogue({ MSM_E2E_PROJECT_DIR: '/e2e/p' }, read)).toBeNull();
    const seam = readE2eCatalogue(
      { MSM_E2E_PROJECT_DIR: '/e2e/p', MSM_E2E_CATALOGUE: '/e2e/catalogue.json' },
      read,
    );
    expect(seam).toMatchObject({
      indexUrl: 'https://plugin.test:4443/plugins/index.json',
      signatureUrl: 'https://plugin.test:4443/plugins/index.json.sig',
      baseUrl: 'https://plugin.test:4443/plugins/',
      hosts: ['plugin.test'],
      ca: 'CERT',
    });
    expect(seam?.publicKey).toEqual(new Uint8Array(32).fill(7));
    expect(await seam?.resolve('plugin.test')).toEqual([{ address: '127.0.0.1', family: 4 }]);
    await expect(seam?.resolve('example.com')).rejects.toThrow(/ENOTFOUND/);
    expect(seam?.isForbiddenAddress('127.0.0.1', 'plugin.test')).toBe(false);
    expect(seam?.isForbiddenAddress('127.0.0.1', 'example.com')).toBe(true);
    // An http: address, a base on another host and a bad key are refused.
    for (const change of [
      { baseUrl: 'http://plugin.test/plugins/' },
      { baseUrl: 'https://example.com/plugins/' },
      { publicKey: 'short' },
    ]) {
      files['/e2e/bad.json'] = JSON.stringify({
        ...JSON.parse(files['/e2e/catalogue.json'] ?? '{}'),
        ...change,
      });
      expect(() =>
        readE2eCatalogue(
          { MSM_E2E_PROJECT_DIR: '/e2e/p', MSM_E2E_CATALOGUE: '/e2e/bad.json' },
          read,
        ),
      ).toThrow(/MSM_E2E_CATALOGUE/);
    }
  });

  it('stand in for the world converter only in e2e mode (B1149)', async () => {
    expect(readE2eConverter({ MSM_E2E_CONVERTER: '/c.mjs' })).toBeNull();
    const on = { MSM_E2E_PROJECT_DIR: '/p' };
    expect(readE2eConverter(on)).toBeNull();
    expect(readE2eConverter({ ...on, MSM_E2E_CONVERTER: '/e2e/c.mjs' })).toBe('/e2e/c.mjs');
    expect(() => readE2eConverter({ ...on, MSM_E2E_CONVERTER: 'c.mjs' })).toThrow(
      /MSM_E2E_CONVERTER/,
    );

    const started: ConvertCommand[] = [];
    const deps = e2eConverterDeps('/e2e/c.mjs', '/electron', (command) => {
      started.push(command);
      return {
        onOutput() {},
        exited: Promise.resolve({ code: 0 }),
        write() {},
        kill() {},
      };
    });
    expect(await deps.download('https://example.invalid/x.jar')).toBe(E2E_CONVERTER_JAR);
    const sha = createHash('sha256').update(E2E_CONVERTER_JAR).digest('hex');
    const targets = await deps.targets();
    expect(targets.length).toBeGreaterThan(0);
    for (const target of targets) {
      expect(target.facts.chunker.sha256).toBe(sha);
      expect(target.facts.chunker.size).toBe(E2E_CONVERTER_JAR.length);
    }
    const java = await deps.findJava(17);
    expect(java.ok && java.java.program).toBe('/electron');
    await deps.start({
      program: '/java',
      args: ['-Xmx2048m', '-jar', '/c.jar', '-i', '/in'],
      cwd: '/scratch',
      env: { A: '1' },
    });
    expect(started).toEqual([
      {
        program: '/electron',
        args: ['/e2e/c.mjs', '-Xmx2048m', '-jar', '/c.jar', '-i', '/in'],
        cwd: '/scratch',
        env: { A: '1', ELECTRON_RUN_AS_NODE: '1' },
      },
    ]);
  });
});
