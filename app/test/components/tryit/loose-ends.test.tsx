// @vitest-environment happy-dom
/**
 * B1181, Try it's loose ends found by the e2e `tryit-2-path`: the sky light follows the ground's
 * dimension (a save's Nether has none; a chosen Sky and the ground never undo each other), the
 * picker lists a project item that only lights a portal, and the worn slots stand above the
 * hotbar rather than over it.
 */
import type { OutputFile } from '@msm/plugin-api';
import {
  buildCatalogue,
  buildEntityCatalogue,
  GROUND_AIR,
  type GroundBlocks,
  type SimLog,
} from '@msm/sim';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { portalIgniterThings, projectThings } from '../../../src/renderer/src/tryit/hotbar';
import { WornSlots } from '../../../src/renderer/src/tryit/panels/WornSlots';
import { LightDrawing } from '../../../src/renderer/src/tryit/render/light';
import { TryItArea, toSimFiles } from '../../../src/renderer/src/tryit/session-source';
import { followTravel } from '../../../src/renderer/src/tryit/travel';
import { demoOutputs, NS, TARGET } from './tryit-fixture';

afterEach(cleanup);

const json = (path: string, contents: unknown): OutputFile =>
  ({ path, contents, layer: 'datapack' }) as OutputFile;

const NETHER = 'minecraft:the_nether';

/** A floor of one block over the whole area, open to the sky above. */
function floor(area: TryItArea): GroundBlocks {
  const world = area.source.world;
  const size = { x: world.sizeX, y: world.sizeY, z: world.sizeZ };
  const blocks = new Uint16Array(size.x * size.y * size.z);
  blocks.fill(1, 0, size.x * size.z);
  return { size, palette: [GROUND_AIR, 'minecraft:netherrack'], blocks };
}

/** Lets the area's listeners (the travel follower) hear a change. */
const settle = (): Promise<void> => new Promise((done) => setTimeout(done, 0));

/** The sky light in the open, a few blocks over the floor. */
const skyAbove = (area: TryItArea): number => area.source.light.skyLight({ x: 4, y: 5, z: 4 });

describe('sky light follows the ground’s dimension (B1181)', () => {
  it('a save’s Nether has none without the jar, and the Overworld’s ground has it again', async () => {
    const area = new TryItArea({ files: toSimFiles(demoOutputs()), target: TARGET });
    const stop = followTravel(area, { vanilla: null });
    expect(skyAbove(area)).toBe(15);
    area.loadGround('world', floor(area), 'My world, the Nether', [], undefined, NETHER);
    await settle();
    expect(area.groundDimension).toBe(NETHER);
    expect(area.source.travel.dimension).toBe(NETHER);
    expect(area.groundSkylight).toBe(false);
    expect(skyAbove(area)).toBe(0);
    area.loadGround('world', floor(area), 'My world', [], undefined, 'minecraft:overworld');
    await settle();
    expect(area.source.travel.dimension).toBe('minecraft:overworld');
    expect(skyAbove(area)).toBe(15);
    area.loadGround('world', floor(area), 'My world, the End', [], undefined, 'minecraft:the_end');
    await settle();
    expect(skyAbove(area)).toBe(0);
    area.loadGround('flat', floor(area), 'Flat');
    await settle();
    expect(area.groundDimension).toBeNull();
    expect(skyAbove(area)).toBe(15);
    stop();
    area.dispose();
  });

  it('reads a dimension type’s has_skylight from the project and the jar', async () => {
    const files = toSimFiles([
      ...demoOutputs(),
      json(`data/${NS}/dimension/dark.json`, { type: `${NS}:dark` }),
      json(`data/${NS}/dimension_type/dark.json`, { has_skylight: false }),
    ]);
    const area = new TryItArea({ files, target: TARGET });
    // The jar says the Nether has sky light here: the jar's own type wins over the names.
    const vanilla = (folder: string, id: string): never =>
      (folder === 'dimension_type' && id === NETHER ? { has_skylight: true } : undefined) as never;
    const stop = followTravel(area, { vanilla });
    area.loadGround('world', floor(area), 'Dark', [], undefined, `${NS}:dark`);
    await settle();
    expect(skyAbove(area)).toBe(0);
    area.loadGround('world', floor(area), 'Nether', [], undefined, NETHER);
    await settle();
    expect(skyAbove(area)).toBe(15);
    stop();
    area.dispose();
  });

  it('weighs a chosen Sky with the ground, so neither gives back what the other took', () => {
    const area = new TryItArea({ files: toSimFiles(demoOutputs()), target: TARGET });
    area.setChosenSkylight(false);
    area.setGroundSkylight(true);
    expect(skyAbove(area)).toBe(0);
    area.setGroundSkylight(false);
    area.setChosenSkylight(true);
    expect(skyAbove(area)).toBe(0);
    area.setGroundSkylight(true);
    expect(skyAbove(area)).toBe(15);
    area.dispose();
  });

  it('the drawing tells a chosen Sky through the area when the source can say it', () => {
    const told: boolean[] = [];
    const direct: boolean[] = [];
    const engine = {
      ...new TryItArea({ files: toSimFiles(demoOutputs()), target: TARGET }).source.light,
      version: 0,
      setSkylight: (on: boolean) => direct.push(on),
    } as never;
    const source = {
      light: engine,
      timeOfDay: () => 6000,
      chooseSkylight: (on: boolean) => told.push(on),
    };
    const drawing = new LightDrawing(() => false);
    const structure = { getSize: () => [1, 1, 1] } as never;
    const nether = { ambient: 0.1, fixedTime: true, skylight: false };
    drawing.follow({ on: true, source, sky: nether, structure });
    drawing.follow({ on: true, source, sky: nether, structure });
    expect(told).toEqual([false]);
    drawing.follow({ on: true, source, sky: null, structure });
    expect(told).toEqual([false, true]);
    expect(direct).toEqual([]);
  });
});

describe('portal igniters in the picker (B1181)', () => {
  const quiet: SimLog = { info: () => {}, onlyInMinecraft: () => {} };
  const files = toSimFiles([
    ...demoOutputs(),
    json(`msm/${NS}/block/sky_portal.json`, {
      format: 1,
      type: 'portal',
      display_name: 'Sky Portal',
      frame: `${NS}:ruby_block`,
      igniter: `${NS}:sky_key`,
      destination: `${NS}:sky_realm`,
    }),
    json(`msm/${NS}/block/tag_portal.json`, {
      format: 1,
      type: 'portal',
      frame: `${NS}:ruby_block`,
      igniter: '#minecraft:creeper_igniters',
      destination: `${NS}:sky_realm`,
    }),
    json(`msm/${NS}/block/fire_portal.json`, {
      format: 1,
      type: 'portal',
      frame: `${NS}:ruby_block`,
      destination: `${NS}:sky_realm`,
    }),
    json(`msm/${NS}/item/sky_key.json`, { format: 1, display_name: 'Sky Key' }),
  ]);
  const folders = TARGET.folders.resource;

  it('lists a project item that only lights a portal, once', () => {
    expect(
      portalIgniterThings(files, folders).map((thing) => [thing.id, thing.name, thing.kind]),
    ).toEqual([[`${NS}:sky_key`, 'Sky Key', 'item']]);
    const things = projectThings(
      buildCatalogue(files, TARGET, quiet),
      buildEntityCatalogue(files, TARGET, quiet),
      files,
      folders,
    );
    expect(things.filter((thing) => thing.id === `${NS}:sky_key`)).toHaveLength(1);
    expect(things.at(-1)?.id).toBe(`${NS}:sky_key`);
  });
});

describe('the worn slots and the hotbar (B1181)', () => {
  it('the worn slots do not place themselves: the view stands them above the hotbar', () => {
    const files = toSimFiles([
      ...demoOutputs(),
      json(`msm/${NS}/item/crown.json`, {
        format: 1,
        display_name: 'Ruby Crown',
        components: { 'msm:armor': { material: 'gold', slot: 'helmet' } },
      }),
    ]);
    const area = new TryItArea({ files, target: TARGET });
    render(
      <WornSlots
        area={area}
        onChanged={() => {}}
        held={{ id: `${NS}:crown`, name: 'Ruby Crown' }}
      />,
    );
    const row = screen.getByTestId('tryit-worn-slots');
    expect(row.className).not.toContain('absolute');
    expect(screen.getByTestId('tryit-wear').getAttribute('title')).toMatch(
      /^Put .*Crown on \(head\)$/,
    );
    area.dispose();
  });
});
