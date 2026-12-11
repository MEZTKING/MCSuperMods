/**
 * The runtime's `registered.json` (B1251, `DevRegistered`) as the app reads it (B1240's
 * `parseRegistered`; the part shows the same files in
 * `components/whats-in-mod/registered-part.test.tsx`): `fixtures/registered-json/` holds the files
 * the runtime writes for MSM's own made-up mods (rewritten by its JUnit test with
 * `UPDATE_GOLDENS=1`), whole and cut at a small size; both read, the cut marker is ignored, and
 * Minecraft's namespace and the refused things are not there.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseRegistered } from '../src/main/bring-in/registered';

const FOLDER = join(__dirname, '..', '..', 'fixtures', 'registered-json');
/** The made-up version the runtime's test renders with. */
const VERSION = 'msm-test-version';

async function golden(name: string): Promise<string> {
  return (await readFile(join(FOLDER, name), 'utf8')).replaceAll('\r\n', '\n');
}

describe('registered.json from the runtime', () => {
  it('reads the whole file as format 1', async () => {
    const file = parseRegistered(await golden('golden.json'), VERSION);
    expect(file).not.toBeNull();
    expect(Object.keys(file?.namespaces ?? {})).toEqual(['msm_made_up', 'msm_made_up_tools']);
    const mod = file?.namespaces.msm_made_up;
    expect(mod?.blocks.map((b) => b.id)).toEqual([
      'msm_made_up:bedrockish',
      'msm_made_up:glow_stone_brick',
      'msm_made_up:odd_numbers',
    ]);
    expect(mod?.blocks[2]).toEqual({
      id: 'msm_made_up:odd_numbers',
      hardness: 0,
      resistance: 1e9,
      light: 15,
    });
    expect(mod?.items.find((i) => i.id === 'msm_made_up:ruby_pie')).toEqual({
      id: 'msm_made_up:ruby_pie',
      maxStack: 16,
      maxDamage: 0,
      food: true,
    });
    expect(mod?.entities).toEqual([
      { id: 'msm_made_up:ruby_golem', category: 'creature', width: 1.4, height: 2.7 },
      { id: 'msm_made_up:spark', category: 'misc', width: 0.25, height: 0.25 },
    ]);
    expect(mod?.sounds).toEqual(['msm_made_up:block.chime', 'msm_made_up:ruby_golem.hurt']);
  });

  it('reads a cut file, its marker ignored', async () => {
    const text = await golden('cut.json');
    expect(JSON.parse(text).cut).toBe(true);
    const file = parseRegistered(text, VERSION);
    expect(file?.namespaces.msm_made_up?.items).toEqual([]);
    expect(file?.namespaces.msm_made_up?.blocks).toHaveLength(3);
  });

  it('refuses the file for another version', async () => {
    expect(parseRegistered(await golden('golden.json'), 'another-version')).toBeNull();
  });
});
