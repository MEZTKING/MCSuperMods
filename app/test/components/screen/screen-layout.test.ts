/// <reference types="node" />
/**
 * The Screen Studio's layout (B1010, ADR 0142 D2, D14): the drawing places a screen as the game
 * does at GUI scale 2 (slots at x + left, y + top, the same on both versions), from a target's
 * `client.screens` facts. With `fixtures/screen-layout/` (B1004's measured readings) present, every
 * case in it is checked; until then the places are checked against the facts and B1001's defaults
 * (176 by 166, title at 8, 6, inventory at 8 and 82 above the bottom, slots 18 apart).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Json } from '@msm/core';
import { describe, expect, it } from 'vitest';
import {
  barCut,
  barLength,
  colourHex,
  colourNumber,
  guiSizeOf,
  inventoryPlaceOf,
  layoutScreen,
  type Pair,
  SCREEN_LAYOUT,
  screenCorner,
  screenGeometry,
} from '../../../src/renderer/src/studios/screen/screen-layout';
import { targetsWith, targetsWithout } from '../../helpers/target-with';

const FIXTURE = join(__dirname, '../../../../fixtures/screen-layout');

/** The default crate: 27 storage slots in rows of nine from 8, 18 (the kind's default). */
const crate = (): Json => ({
  size: { width: 176, height: 166 },
  background: 'minecraft:gui/container/shulker_box',
  slots: Array.from({ length: 27 }, (_unused, index) => ({
    role: 'storage',
    index,
    x: 8 + (index % 9) * 18,
    y: 18 + Math.floor(index / 9) * 18,
  })),
});

/** The targets with client facts (`client`; none on an older target, ADR 0158 D9). */
const geometries = targetsWith((target) => target.client).map((bundle) => ({
  id: bundle.target.id,
  geometry: screenGeometry(bundle.target.client?.screens),
}));

describe('screen layout', () => {
  it('reads both targets’ facts as B1001’s defaults', () => {
    expect(geometries).toHaveLength(2);
    for (const { geometry } of geometries) {
      expect(geometry).toEqual(screenGeometry());
      expect(geometry.slotSize).toBe(18);
      expect(geometry.defaultSize).toEqual({ width: 176, height: 166 });
      expect(geometry.inventory).toEqual({ columns: 9, rows: 3, left: 8, aboveBottom: 82 });
      expect(geometry.hotbar).toEqual({ columns: 9, dx: 0, below: 58 });
      expect(geometry.maxSlots).toBe(54);
    }
  });

  it('reads the defaults on a target without client facts (ADR 0158 D9)', () => {
    for (const bundle of targetsWithout((target) => target.client)) {
      expect(screenGeometry(bundle.target.client?.screens), bundle.target.id).toEqual(
        screenGeometry(),
      );
    }
  });

  it('places the screen in the middle of the GUI as the game does (whole pixels)', () => {
    expect(guiSizeOf([1920, 1080], 2)).toEqual([960, 540]);
    expect(guiSizeOf([1921, 1081], 2)).toEqual([961, 541]);
    expect(guiSizeOf([1366, 768], 3)).toEqual([456, 256]);
    expect(screenCorner([960, 540], { width: 176, height: 166 })).toEqual([392, 187]);
    expect(screenCorner([961, 541], { width: 176, height: 166 })).toEqual([392, 187]);
    expect(screenCorner([456, 256], { width: 176, height: 222 })).toEqual([140, 17]);
  });

  it('puts the slots, title and player’s inventory at x + left, y + top on both versions', () => {
    const layouts = geometries.map(({ geometry }) => layoutScreen(crate(), { geometry }));
    expect(layouts[0]).toEqual(layouts[1]);
    const layout = layouts[0];
    if (layout === undefined) throw new Error('No layout.');
    expect([layout.left, layout.top]).toEqual([392, 187]);
    expect(layout.background).toEqual([392, 187, 176, 166]);
    expect(layout.title).toEqual({ x: 400, y: 193, colour: 0x404040 });
    expect(layout.slots).toHaveLength(27);
    expect([layout.slots[0]?.screenX, layout.slots[0]?.screenY]).toEqual([400, 205]);
    expect([layout.slots[26]?.screenX, layout.slots[26]?.screenY]).toEqual([544, 241]);
    // B1000 CS2: the inventory at (8, 84) and the hotbar at (8, 142) in the default size.
    expect(layout.inventory?.[0]).toEqual([400, 271]);
    expect(layout.inventory?.[26]).toEqual([544, 307]);
    expect(layout.hotbar?.[0]).toEqual([400, 329]);
    expect(layout.hotbar?.[8]).toEqual([544, 329]);
    expect(layout.inventoryLabel).toEqual([400, 259]);
  });

  it('keeps the inventory 82 above the bottom of a taller screen, or where it is written', () => {
    const tall = { ...(crate() as object), size: { width: 176, height: 222 } };
    expect(inventoryPlaceOf(tall)).toEqual([8, 140]);
    expect(inventoryPlaceOf({ ...tall, player_inventory: { x: 30, y: 120 } })).toEqual([30, 120]);
    expect(inventoryPlaceOf({ ...tall, player_inventory: false })).toBeNull();
    const hidden = layoutScreen({ ...tall, player_inventory: false });
    expect(hidden.inventory).toBeNull();
    expect(hidden.hotbar).toBeNull();
    expect(hidden.inventoryLabel).toBeNull();
  });

  it('cuts bars as they fill, any work showing a pixel, with stand-in sizes for unknown pictures', () => {
    expect(barLength(0.5, 24)).toBe(12);
    expect(barLength(0.52, 24)).toBe(13);
    expect(barLength(0.001, 24)).toBe(1);
    expect(barLength(0, 24)).toBe(0);
    expect(barLength(2, 24)).toBe(24);
    expect(barLength(Number.NaN, 24)).toBe(0);
    expect(barCut('right', 24, 16, 0.5)).toEqual([0, 0, 12, 16]);
    expect(barCut('left', 24, 16, 0.25)).toEqual([18, 0, 6, 16]);
    expect(barCut('up', 14, 14, 0.5)).toEqual([0, 7, 14, 7]);
    expect(barCut('down', 14, 14, 1)).toEqual([0, 0, 14, 14]);
    const layout = layoutScreen(
      {
        bars: [
          { source: 'progress', x: 79, y: 34, picture: 'demo:gui/arrow' },
          { source: 'fuel', x: 56, y: 36, picture: 'demo:gui/flame' },
        ],
      },
      {
        barSize: (picture) => (picture === 'demo:gui/arrow' ? [22, 15] : undefined),
        values: { progress: 0.5, fuel: 0.5 },
      },
    );
    expect(layout.bars[0]).toMatchObject({
      width: 22,
      height: 15,
      standIn: false,
      direction: 'right',
    });
    expect(layout.bars[0]?.cut).toEqual([0, 0, 11, 15]);
    expect(layout.bars[1]).toMatchObject({ width: 14, height: 14, standIn: true, direction: 'up' });
    expect(layout.bars[1]?.cut).toEqual([0, 7, 14, 7]);
  });

  it('writes and reads colours as #rrggbb', () => {
    expect(colourHex(0x404040)).toBe('#404040');
    expect(colourHex(0)).toBe('#000000');
    expect(colourNumber('#FFAA00')).toBe(0xffaa00);
    expect(colourNumber('red')).toBeUndefined();
  });
});

/** One case of B1004's fixture (the fields present are checked). */
interface FixtureCase {
  window: [number, number];
  scale: number;
  gui?: Pair;
  left?: number;
  top?: number;
  title?: Pair;
  slots?: Pair[];
  inventory?: Pair[];
  hotbar?: Pair[];
}

interface FixtureScreen {
  name: string;
  /** The target the readings were taken on; every target when absent. */
  target?: string;
  definition: Json;
  cases: FixtureCase[];
}

/** The fixture's screens, or `null` while `fixtures/screen-layout/` is not there (B1004). */
function fixtureScreens(): FixtureScreen[] | null {
  if (!existsSync(FIXTURE)) return null;
  const out: FixtureScreen[] = [];
  for (const file of readdirSync(FIXTURE)
    .filter((name) => name.endsWith('.json'))
    .sort()) {
    const parsed = JSON.parse(readFileSync(join(FIXTURE, file), 'utf8')) as {
      screens?: FixtureScreen[];
    };
    out.push(...(parsed.screens ?? []));
  }
  return out;
}

describe('screen layout against the game', () => {
  const screens = fixtureScreens();

  it.runIf(existsSync(join(FIXTURE, 'golden.json')))('cuts every bar as the runtime does', () => {
    const golden = JSON.parse(readFileSync(join(FIXTURE, 'golden.json'), 'utf8')) as {
      bar_cuts?: {
        direction: string;
        filled: number;
        max: number;
        size: [number, number];
        value: number;
      }[];
    };
    const cuts = golden.bar_cuts ?? [];
    expect(cuts.length).toBeGreaterThan(0);
    for (const cut of cuts) {
      const along = cut.direction === 'up' || cut.direction === 'down' ? cut.size[1] : cut.size[0];
      const ratio = cut.max > 0 ? cut.value / cut.max : 0;
      expect(barLength(ratio, along), JSON.stringify(cut)).toBe(cut.filled);
    }
  });

  it.runIf(screens !== null)('matches every reading in fixtures/screen-layout/', () => {
    for (const screen of screens ?? []) {
      for (const { id, geometry } of geometries) {
        if (screen.target !== undefined && screen.target !== id) continue;
        for (const reading of screen.cases) {
          const layout = layoutScreen(screen.definition, {
            geometry,
            window: reading.window,
            scale: reading.scale,
          });
          const name = `${screen.name} on ${id} at scale ${String(reading.scale)}`;
          if (reading.gui !== undefined) expect(layout.gui, name).toEqual(reading.gui);
          if (reading.left !== undefined) expect(layout.left, name).toBe(reading.left);
          if (reading.top !== undefined) expect(layout.top, name).toBe(reading.top);
          if (reading.title !== undefined) {
            expect([layout.title.x, layout.title.y], name).toEqual(reading.title);
          }
          if (reading.slots !== undefined) {
            expect(
              layout.slots.map((slot) => [slot.screenX, slot.screenY]),
              name,
            ).toEqual(reading.slots);
          }
          if (reading.inventory !== undefined)
            expect(layout.inventory, name).toEqual(reading.inventory);
          if (reading.hotbar !== undefined) expect(layout.hotbar, name).toEqual(reading.hotbar);
        }
      }
    }
  });

  it.runIf(screens === null)(
    'matches the facts and defaults until fixtures/screen-layout/ is measured (B1004)',
    () => {
      for (const { geometry } of geometries) {
        for (const scale of [1, 2, 3, 4]) {
          const window: [number, number] = [1920, 1080];
          const layout = layoutScreen(crate(), { geometry, window, scale });
          const gui = guiSizeOf(window, scale);
          const left = Math.trunc((gui[0] - 176) / 2);
          const top = Math.trunc((gui[1] - 166) / 2);
          expect([layout.left, layout.top]).toEqual([left, top]);
          expect([layout.title.x, layout.title.y]).toEqual([
            left + SCREEN_LAYOUT.title.x,
            top + SCREEN_LAYOUT.title.y,
          ]);
          expect(layout.slots.map((slot) => [slot.screenX - left, slot.screenY - top])).toEqual(
            Array.from({ length: 27 }, (_unused, index) => [
              8 + (index % 9) * 18,
              18 + Math.floor(index / 9) * 18,
            ]),
          );
          expect(layout.inventory?.[0]).toEqual([left + 8, top + 166 - 82]);
          expect(layout.hotbar?.[0]).toEqual([left + 8, top + 166 - 82 + 58]);
        }
      }
    },
  );
});
