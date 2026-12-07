/**
 * The client batch in the library (ADR 0142; B1012): the Storage crate's and the Machine's
 * **Give it its own screen** (off: the bundle of earlier versions; on: an `msm:screen` with MSM's
 * own pictures), the Custom mob's archer holding a bow, MSM's screen pictures, and the examples
 * Crate with its own screen, A workshop and The archers' camp. Validation with the real plugins on
 * both targets lives in `packages/exporters/test/library.test.ts`.
 */
import { inflateSync } from 'node:zlib';
import type { ContentBundle, Json, JsonObject } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { crateScreenHeight, machineScreenSlots } from '../src/content/screens';
import {
  fuelFlamePng,
  GUI_ARROW_SIZE,
  GUI_FLAME_SIZE,
  GUI_TEXTURE_SIZE,
  libraryExamples,
  progressArrowPng,
  screenBackgroundPng,
} from '../src/index';
import { customMobBundle } from '../src/starters/custom-mob';
import { machineBundle } from '../src/starters/machine';
import { storageCrateBundle } from '../src/starters/storage-crate';

const target = (builtInTargets[0] as (typeof builtInTargets)[number]).target;
const context = (values: Record<string, Json>) => ({
  namespace: 'demo',
  projectName: 'Demo',
  target,
  values,
});

const crate = (values: Record<string, Json> = {}): ContentBundle =>
  storageCrateBundle(context(values));
const machine = (values: Record<string, Json> = {}): ContentBundle =>
  machineBundle(context(values));

const find = (bundle: ContentBundle, id: string): JsonObject => {
  const found = bundle.elements.find((entry) => entry.id === id);
  if (found === undefined) throw new Error(`no ${id}`);
  return found.data as JsonObject;
};
const component = (bundle: ContentBundle, id: string, name: string): JsonObject =>
  (find(bundle, id).components as JsonObject)[name] as JsonObject;

/** The width, height and RGBA pixels of a PNG written by `encodePng` (filter none). */
function decode(bytes: Uint8Array): { width: number; height: number; rgba: Uint8Array } {
  const buffer = Buffer.from(bytes);
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  const idat: Buffer[] = [];
  for (let at = 8; at < buffer.length; ) {
    const length = buffer.readUInt32BE(at);
    const type = buffer.toString('latin1', at + 4, at + 8);
    if (type === 'IDAT') idat.push(buffer.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    rgba.set(raw.subarray(y * (1 + width * 4) + 1, (y + 1) * (1 + width * 4)), y * width * 4);
  }
  return { width, height, rgba };
}

const pixel = (image: ReturnType<typeof decode>, x: number, y: number): number[] => [
  ...image.rgba.subarray((y * image.width + x) * 4, (y * image.width + x) * 4 + 4),
];

describe('Give it its own screen (ADR 0142 D2; B1012)', () => {
  it('is off by default, and off is the bundle of earlier versions', () => {
    for (const build of [crate, machine]) {
      const plain = build();
      expect(build({ own_screen: false })).toEqual(plain);
      expect(plain.elements.some((entry) => entry.kind === 'msm:screen')).toBe(false);
      expect(JSON.stringify(plain)).not.toContain('"screen"');
    }
  });

  it("gives a crate its own screen of its rows, on MSM's picture", () => {
    for (const [size, rows] of [
      ['small', 1],
      ['medium', 3],
      ['large', 6],
    ] as const) {
      const bundle = crate({ own_screen: true, size });
      expect(component(bundle, 'demo:supply_crate', 'msm:container').screen).toBe(
        'demo:supply_crate_screen',
      );
      const screen = find(bundle, 'demo:supply_crate_screen');
      expect(screen.size).toEqual({ width: 176, height: crateScreenHeight(rows) });
      expect(screen.background).toBe('demo:gui/container/supply_crate');
      expect((screen.slots as JsonObject[]).length).toBe(rows * 9);
      const picture = bundle.assets.find(
        (entry) => entry.path === 'textures/gui/container/supply_crate.png',
      );
      expect(picture).toBeDefined();
      const image = decode(picture?.bytes as Uint8Array);
      expect([image.width, image.height]).toEqual([GUI_TEXTURE_SIZE, GUI_TEXTURE_SIZE]);
      // The panel is grey inside, a slot frame mid grey, and nothing past the screen.
      expect(pixel(image, 4, 4)).toEqual([198, 198, 198, 255]);
      expect(pixel(image, 8, 18)).toEqual([139, 139, 139, 255]);
      expect(pixel(image, 200, 200)).toEqual([0, 0, 0, 0]);
    }
    expect(crateScreenHeight(3)).toBe(166);
  });

  it("keeps vanilla's screens for a double chest and a crate that keeps its contents", () => {
    for (const values of [{ double: true }, { keep_contents: true }]) {
      const on = crate({ ...values, own_screen: true });
      expect(on).toEqual(crate(values));
    }
  });

  it('gives a machine its own screen with the furnace slots, an arrow and a flame', () => {
    const bundle = machine({ own_screen: true });
    expect(component(bundle, 'demo:grinder', 'msm:machine').screen).toBe('demo:grinder_screen');
    const screen = find(bundle, 'demo:grinder_screen');
    expect(screen.slots).toEqual([
      { role: 'input', index: 0, x: 56, y: 17 },
      { role: 'fuel', index: 1, x: 56, y: 53 },
      { role: 'output', index: 2, x: 116, y: 35 },
    ]);
    expect(screen.bars).toEqual([
      { source: 'progress', x: 79, y: 34, picture: 'demo:gui/container/grinder_arrow' },
      { source: 'fuel', x: 56, y: 36, picture: 'demo:gui/container/grinder_flame' },
    ]);
    expect(bundle.assets.map((entry) => entry.path)).toEqual(
      expect.arrayContaining([
        'textures/gui/container/grinder.png',
        'textures/gui/container/grinder_arrow.png',
        'textures/gui/container/grinder_flame.png',
      ]),
    );
  });

  it('keeps the output at slot 2 and draws no flame for a machine that burns no fuel', () => {
    const bundle = machine({ own_screen: true, power: 'redstone' });
    const screen = find(bundle, 'demo:grinder_screen');
    expect(screen.slots).toEqual([
      { role: 'input', index: 0, x: 56, y: 35 },
      { role: 'output', index: 2, x: 116, y: 35 },
    ]);
    expect((screen.bars as JsonObject[]).map((bar) => bar.source)).toEqual(['progress']);
    expect(bundle.assets.some((entry) => entry.path.endsWith('grinder_flame.png'))).toBe(false);
  });

  it('numbers more slots inputs first, then fuel, then outputs', () => {
    expect(machineScreenSlots({ inputs: 2, fuel: true, outputs: 2 })).toEqual([
      { role: 'input', index: 0, x: 38, y: 17 },
      { role: 'input', index: 1, x: 56, y: 17 },
      { role: 'fuel', index: 2, x: 56, y: 53 },
      { role: 'output', index: 3, x: 116, y: 35 },
      { role: 'output', index: 4, x: 146, y: 35 },
    ]);
    const four = machineScreenSlots({ inputs: 4, fuel: false, outputs: 4 });
    expect(four.map((slot) => slot.index)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    for (const slot of four) {
      expect(slot.x).toBeGreaterThanOrEqual(0);
      expect(slot.x + 16).toBeLessThanOrEqual(176);
      expect(slot.y + 16).toBeLessThanOrEqual(84);
    }
  });
});

describe("MSM's screen pictures (B1012)", () => {
  it('draws byte-stable bars of the furnace sizes', () => {
    expect(progressArrowPng()).toEqual(progressArrowPng());
    const arrow = decode(progressArrowPng());
    expect([arrow.width, arrow.height]).toEqual([GUI_ARROW_SIZE.width, GUI_ARROW_SIZE.height]);
    expect(pixel(arrow, 2, 8)).toEqual([255, 255, 255, 255]);
    expect(pixel(arrow, 2, 0)).toEqual([0, 0, 0, 0]);
    const flame = decode(fuelFlamePng());
    expect([flame.width, flame.height]).toEqual([GUI_FLAME_SIZE.width, GUI_FLAME_SIZE.height]);
    expect(pixel(flame, 6, 10)[3]).toBe(255);
    expect(pixel(flame, 0, 0)).toEqual([0, 0, 0, 0]);
  });

  it('draws a big frame for a main output and the empty bars on the panel', () => {
    const image = decode(
      screenBackgroundPng({
        width: 176,
        height: 166,
        slots: [{ x: 116, y: 35, big: true }],
        inventory: null,
        arrow: { x: 79, y: 34 },
      }),
    );
    expect(pixel(image, 112, 31)).toEqual([139, 139, 139, 255]);
    expect(pixel(image, 111, 30)).toEqual([55, 55, 55, 255]);
    expect(pixel(image, 82, 42)).toEqual([139, 139, 139, 255]);
    // No inventory frames without the player's inventory.
    expect(pixel(image, 8, 84)).toEqual([198, 198, 198, 255]);
  });
});

describe("the Custom mob's archer (ADR 0142 D6; B1012)", () => {
  it('holds a bow at its arm bones; other behaviours hold nothing', () => {
    const archer = customMobBundle(context({ behaviour: 'archer' }));
    const components = find(archer, 'demo:ruby_golem').components as JsonObject;
    expect(components['msm:held_items']).toEqual({ main_hand: { id: 'minecraft:bow' } });
    expect((components['msm:animated_model'] as JsonObject).hands).toEqual({
      right: 'right_arm',
      left: 'left_arm',
    });
    const neutral = customMobBundle(context({}));
    expect(JSON.stringify(neutral)).not.toContain('held_items');
    expect(JSON.stringify(neutral)).not.toContain('"hands"');
  });
});

describe('the client batch examples (B1012)', () => {
  const build = (id: string): ContentBundle => {
    const example = libraryExamples.find((entry) => entry.id === id);
    if (example === undefined) throw new Error(`no ${id}`);
    return example.build(context({})) as ContentBundle;
  };

  it("shows a crate's own screen as the per-kind example of msm:screen", () => {
    const bundle = build('example_msm_screen');
    expect(bundle.elements.map((entry) => entry.kind)).toContain('msm:screen');
    expect(component(bundle, 'demo:tool_crate', 'msm:container').screen).toBe(
      'demo:tool_crate_screen',
    );
  });

  it('builds the workshop: a crusher with a byproduct, an alloy furnace and a pedestal', () => {
    const bundle = build('example_msm_workshop');
    const crusher = component(bundle, 'demo:stone_crusher', 'msm:machine');
    expect(crusher).toEqual({
      slots: { inputs: 1, outputs: 2 },
      screen: 'demo:stone_crusher_screen',
    });
    expect(find(bundle, 'demo:stone_crusher_screen').slots).toHaveLength(4);
    const alloy = component(bundle, 'demo:alloy_furnace', 'msm:machine');
    expect(alloy.slots).toEqual({ inputs: 2, outputs: 1 });
    expect(find(bundle, 'demo:alloy_furnace_screen').slots).toHaveLength(4);
    expect(component(bundle, 'demo:display_pedestal', 'msm:display')).toMatchObject({
      items: [{ slot: 0 }],
    });
    for (const id of ['stone_crusher', 'alloy_furnace']) {
      for (const suffix of ['', '_arrow', '_flame']) {
        expect(
          bundle.assets.some((entry) => entry.path === `textures/gui/container/${id}${suffix}.png`),
          `${id}${suffix}`,
        ).toBe(true);
      }
    }
  });

  it("builds the archers' camp: bows, a captain with a model of its own and a trail", () => {
    const bundle = build('example_msm_archers_camp');
    const archer = find(bundle, 'demo:camp_archer').components as JsonObject;
    expect(archer['msm:held_items']).toEqual({ main_hand: { id: 'minecraft:bow' } });
    const variants = (archer['msm:variants'] as { variants: JsonObject[] }).variants;
    expect(variants.map((variant) => variant.id)).toEqual([
      'default',
      'variant_1',
      'variant_2',
      'captain',
    ]);
    expect(variants.at(-1)).toMatchObject({
      geometry: 'demo:entity/camp_archer_captain',
      scale: 1.25,
    });
    expect(bundle.elements.some((entry) => entry.id === 'demo:entity/camp_archer_captain')).toBe(
      true,
    );
    const bomb = (find(bundle, 'demo:smoke_bomb').components as JsonObject)[
      'msm:throwable'
    ] as JsonObject;
    expect(bomb.trail).toMatchObject({ particle: 'minecraft:campfire_cosy_smoke', rate: 1 });
  });
});
