/**
 * **Share my mod** follows the mod's loader choice (ADR 0083 D4, ADR 0159 D6): `share-mod.ts`
 * takes Export as a mod…'s rows as the dialog opens, so a mod made for NeoForge gets the NeoForge
 * jar, a mod made for both one jar each named `<mod id>-<version>+<loader>.jar`, and NeoForge on a
 * version without a build is refused in the dialog's words. The window runs the plan through
 * `ProjectSession.exportFabricJar` (Fabric alone) or `exportMod`, as here.
 */
import { createMemoryFileSystem, type ProjectLoader, utf8 } from '@msm/core';
import { createZipBytes } from '@msm/exporters';
import type { Problem, Project, Target } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { type LoaderRow, loaderRows } from '../../src/renderer/src/components/ExportModDialog';
import { playLoaders } from '../../src/renderer/src/session/project-session';
import {
  fabricAlone,
  SHARE_DONE_BOTH_LINE,
  SHARE_DONE_LINE,
  type SharePlan,
  shareBlockedLine,
  sharedBar,
  sharePlan,
  shareRefusedLine,
  shareSavedLine,
} from '../../src/renderer/src/session/share-mod';
import { targetWith } from '../helpers/target-with';
import { newSession } from '../session-fixture';

const NEOFORGE = { mcVersion: '26.4', neoforge: 'stable' as const };
const NO_NEOFORGE = { mcVersion: '26.4' };

/** A mod with only its settings, as the plan reads it. */
const made = (loaders?: ProjectLoader[]): Project =>
  ({ settings: loaders === undefined ? {} : { 'msm.loaders': loaders } }) as unknown as Project;

describe('sharePlan', () => {
  it('keeps the Fabric jar alone for a mod that names no loader', () => {
    const plan = sharePlan(playLoaders(made()), NEOFORGE);
    expect(plan).toEqual({ loaders: ['fabric'], refused: null });
    expect(fabricAlone(plan)).toBe(true);
  });

  it('gives the NeoForge jar alone for a mod made for NeoForge', () => {
    const plan = sharePlan(playLoaders(made(['neoforge'])), NEOFORGE);
    expect(plan).toEqual({ loaders: ['neoforge'], refused: null });
    expect(fabricAlone(plan)).toBe(false);
  });

  it('gives both jars, in the mod’s order, for a mod made for both', () => {
    expect(sharePlan(playLoaders(made(['fabric', 'neoforge'])), NEOFORGE).loaders).toEqual([
      'fabric',
      'neoforge',
    ]);
  });

  it('refuses NeoForge in the dialog’s words on a version without it', () => {
    const alone = sharePlan(playLoaders(made(['neoforge'])), NO_NEOFORGE);
    expect(alone.loaders).toEqual([]);
    expect(alone.refused).toBe('NeoForge has no build for Minecraft 26.4 yet');
    expect(shareRefusedLine(alone.refused ?? '')).toBe(
      'Your mod could not be made: NeoForge has no build for Minecraft 26.4 yet.',
    );
    const both = sharePlan(playLoaders(made(['fabric', 'neoforge'])), NO_NEOFORGE);
    expect(both.loaders).toEqual(['fabric']);
    expect(fabricAlone(both)).toBe(true);
  });
});

describe('sharePlan and Export as a mod…’s rows', () => {
  it('ticks the rows the dialog ticks as it opens, for every choice and version', () => {
    const choices: (ProjectLoader[] | undefined)[] = [
      undefined,
      ['fabric'],
      ['neoforge'],
      ['fabric', 'neoforge'],
      ['neoforge', 'fabric'],
    ];
    for (const loaders of choices) {
      const targets: Pick<Target, 'mcVersion' | 'neoforge'>[] = [
        NEOFORGE,
        NO_NEOFORGE,
        { mcVersion: '26.4', neoforge: 'beta' },
      ];
      for (const target of targets) {
        const rows: LoaderRow[] = loaderRows(made(loaders), target);
        expect(sharePlan(playLoaders(made(loaders)), target)).toEqual({
          loaders: rows.filter((row) => row.reason === null).map((row) => row.loader),
          refused: rows.find((row) => row.reason !== null)?.reason ?? null,
        });
      }
    }
  });
});

describe('the words once saved', () => {
  const leftOut: Problem = {
    severity: 'warning',
    code: 'export.neoforge.left-out',
    message: 'A key bind is left out of the NeoForge jar.',
  } as Problem;

  it('keeps Fabric’s words for the Fabric jar', () => {
    const plan: SharePlan = { loaders: ['fabric'], refused: null };
    expect(shareSavedLine(plan, [])).toBe(
      'Your mod is saved as one file. Friends put it in their mods folder, next to Fabric’s mod library.',
    );
  });

  it('names NeoForge, both files and what NeoForge leaves out', () => {
    expect(shareSavedLine({ loaders: ['neoforge'], refused: null }, [leftOut])).toBe(
      'Your mod is saved as one file. Friends put it in their mods folder, in a Minecraft with NeoForge. 1 thing(s) are left out of the NeoForge file; Problems says which.',
    );
    const both: SharePlan = { loaders: ['fabric', 'neoforge'], refused: null };
    expect(shareSavedLine(both, [])).toMatch(/^Your mod is saved as two files/);
  });

  it('says how many things block it, as before', () => {
    expect(shareBlockedLine(2)).toBe(
      'Your mod could not be made: 2 thing(s) to fix first. See Things to fix.',
    );
  });

  it('says why only the Fabric file was saved', () => {
    expect(
      shareSavedLine(
        { loaders: ['fabric'], refused: 'NeoForge has no build for Minecraft 26.4 yet' },
        [],
      ),
    ).toMatch(/ Only the Fabric file: NeoForge has no build for Minecraft 26\.4 yet\.$/);
  });
});

describe('the bar and Where is it?', () => {
  function reveal() {
    const shown: string[] = [];
    return { shown, shell: { showItemInFolder: async (path: string) => void shown.push(path) } };
  }

  it('shows the one file for a mod made for one loader', async () => {
    const { shown, shell } = reveal();
    const bar = sharedBar({ location: '/exports/ruby.jar' }, shell);
    expect(bar.line).toBe(SHARE_DONE_LINE);
    await bar.show();
    expect(shown).toEqual(['/exports/ruby.jar']);
  });

  it('says two files for Both and shows their folder once when they share it', async () => {
    const { shown, shell } = reveal();
    const locations = ['/exports/ruby-1.0.0+fabric.jar', '/exports/ruby-1.0.0+neoforge.jar'];
    const bar = sharedBar({ location: locations[0], locations }, shell);
    expect(bar.line).toBe(SHARE_DONE_BOTH_LINE);
    expect(bar.line).toMatch(/Give the files to friends: one for Fabric, one for NeoForge\./);
    await bar.show();
    expect(shown).toEqual(['/exports/ruby-1.0.0+fabric.jar']);
  });

  it('shows each folder when the two files went to different folders', async () => {
    const { shown, shell } = reveal();
    const locations = ['C:\\mods\\ruby+fabric.jar', 'D:\\neo\\ruby+neoforge.jar'];
    await sharedBar({ locations }, shell).show();
    expect(shown).toEqual(locations);
  });

  /** A shell that can also open a folder, as the window's has (ADR 0159 F10). */
  function opener() {
    const shown: string[] = [];
    const opened: string[] = [];
    return {
      shown,
      opened,
      shell: {
        showItemInFolder: async (path: string) => void shown.push(path),
        openFolder: async (path: string) => void opened.push(path),
      },
    };
  }

  it('opens the one folder for a Both mod whose two files share it', async () => {
    const { shown, opened, shell } = opener();
    const locations = ['/exports/ruby-1.0.0+fabric.jar', '/exports/ruby-1.0.0+neoforge.jar'];
    await sharedBar({ location: locations[0], locations }, shell).show();
    expect(opened).toEqual(['/exports']);
    expect(shown).toEqual([]);
  });

  it('opens a drive folder with its separator', async () => {
    const { opened, shell } = opener();
    await sharedBar({ locations: ['C:\\ruby+fabric.jar', 'C:\\ruby+neoforge.jar'] }, shell).show();
    expect(opened).toEqual(['C:\\']);
  });

  it('keeps the two reveals when the files are in two folders', async () => {
    const { shown, opened, shell } = opener();
    const locations = ['C:\\mods\\ruby+fabric.jar', 'D:\\neo\\ruby+neoforge.jar'];
    await sharedBar({ locations }, shell).show();
    expect(opened).toEqual([]);
    expect(shown).toEqual(locations);
  });

  it('still selects the one file of a mod made for one loader', async () => {
    const { shown, opened, shell } = opener();
    await sharedBar({ location: '/exports/ruby.jar' }, shell).show();
    expect(opened).toEqual([]);
    expect(shown).toEqual(['/exports/ruby.jar']);
  });
});

describe('Share my mod through the session', () => {
  const neoforgeRuntime = createZipBytes([
    { path: 'META-INF/neoforge.mods.toml', data: utf8.encode('modLoader = "javafml"\n') },
  ]);

  async function share(loaders: readonly ProjectLoader[]) {
    const { session, platform, calls } = newSession(createMemoryFileSystem());
    platform.exports = {
      ...platform.exports,
      runtimeJar: async () => new Uint8Array([0x50, 0x4b, 0x05, 0x06, 1, 2, 3]),
      neoforgeRuntimeJar: async () => neoforgeRuntime,
    };
    const opened = await session.newProject({ targetId: targetWith('neoforge'), loaders });
    if (!opened.ok) throw new Error('no project');
    const plan = sharePlan(session.playLoaders(), session.target);
    const result = fabricAlone(plan)
      ? await session.exportFabricJar({})
      : await session.exportMod({}, plan.loaders);
    return { result, names: calls.saved.map((saved) => saved.defaultName) };
  }

  it('saves only the NeoForge jar for a mod made for NeoForge', async () => {
    const { result, names } = await share(['neoforge']);
    expect(result.ok).toBe(true);
    expect(names).toEqual([expect.stringMatching(/^[a-z][a-z0-9_]+\.jar$/)]);
  });

  it('saves both jars by Export as a mod…’s names for a mod made for both', async () => {
    const { result, names } = await share(['fabric', 'neoforge']);
    expect(result.ok).toBe(true);
    expect(names).toEqual([
      expect.stringMatching(/^[a-z0-9_-]+-.+\+fabric\.jar$/),
      expect.stringMatching(/^[a-z0-9_]+-.+\+neoforge\.jar$/),
    ]);
  });
});
