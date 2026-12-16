/**
 * What a NeoForge mod registered, after a Play on NeoForge (ADR 0159 D7, NQ8; B1416): the
 * NeoForge runtime's dev mode writes `<gameDir>/msm-dev/registered.json` in the same format as the
 * Fabric one (B1400 found it at server start), so main's bring-in service reads it from whichever
 * test instance Play last reported, here a NeoForge one, for the page's part
 * (`components/whats-in-mod/registered-part.test.tsx`) to put in words. The file is `fixtures/registered-json/golden.json`, MSM's own
 * made-up mods.
 */
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { REGISTERED_FILE, REGISTERED_FOLDER } from '../../src/main/bring-in/registered';
import { createBringInService } from '../../src/main/platform/bring-in';

const GOLDEN = join(__dirname, '..', '..', '..', 'fixtures', 'registered-json', 'golden.json');
const VERSION = '99.0';

let temp: string;
beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-registered-neoforge-'));
});
afterEach(async () => {
  await rm(temp, { recursive: true, force: true });
});

describe('what it registered, after a Play on NeoForge', () => {
  it('reads the NeoForge test instance’s file as the Fabric one’s, and the part says it', async () => {
    // A NeoForge test instance's game folder, as Play reports it after a Play on NeoForge.
    const gameDir = join(temp, 'instances', `MCSuperMods Test NeoForge (${VERSION})`, 'minecraft');
    await mkdir(join(gameDir, REGISTERED_FOLDER), { recursive: true });
    const golden = JSON.parse(await readFile(GOLDEN, 'utf8')) as { mcVersion: string };
    await writeFile(
      join(gameDir, REGISTERED_FOLDER, REGISTERED_FILE),
      JSON.stringify({ ...golden, mcVersion: VERSION }),
    );
    let played: string | null = null;
    const service = createBringInService({
      dialogs: { openFiles: async () => [], pickDirectory: async () => null },
      locations: {
        resolve: async () => ({ locations: [], selected: null, targetMissing: false }) as never,
      },
      managedGameDir: () => played,
      cacheDir: join(temp, 'downloads'),
      start: async () => {
        throw new Error('no pack is read here');
      },
    });
    try {
      // Before a Play there is nothing to read.
      expect(await service.registered({ mcVersion: VERSION })).toBeNull();
      played = gameDir;
      const answer = await service.registered({ mcVersion: VERSION });
      expect(answer?.file.mcVersion).toBe(VERSION);
      // What the page's part puts in words (its own tests): the mod's namespace and its things.
      const made = answer?.file.namespaces.msm_made_up;
      expect(made?.blocks.map((block) => block.id)).toContain('msm_made_up:glow_stone_brick');
      expect(made?.entities.length).toBeGreaterThan(0);
      // Another version's file is not this one's.
      expect(await service.registered({ mcVersion: '1.90.1' })).toBeNull();
    } finally {
      service.dispose();
    }
  });
});
