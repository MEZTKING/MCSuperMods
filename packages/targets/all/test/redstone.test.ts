import { readFile } from 'node:fs/promises';
import type { RedstoneFacts } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { builtInTargets, readVendoredJson, targetFacts } from '../src/index';

/**
 * `TargetFacts.redstone` (ADR 0138 D3; plugin API 1.35.0, plan brief B901) against what the B900
 * spike measured (`docs/reference/spikes/b900/facts.json`), on both built-in targets: every fact
 * as the spike wrote it but for what it did not measure, and every block id and block state
 * property tied to the target's vendored `blocks.json`. Also `GameRuleFacts.defaults` (B901),
 * every vanilla game rule's value on a new world, against the vendored registry and mcdoc.
 */

const nodeReadFile = async (url: URL): Promise<Uint8Array> => readFile(url);

const FACTS_URL = new URL('../../../../docs/reference/spikes/b900/facts.json', import.meta.url);

type Json = unknown;
type JsonObject = Record<string, Json>;

/** The vendored `blocks.json`: each block's properties (name to values) and default state. */
type VendoredBlocks = Record<string, [Record<string, string[]>, Record<string, string>]>;

/** The spike's version name of a target. */
const SPIKE_VERSION: Readonly<Record<string, string>> = {
  'mc-26.3': '26.3',
  'mc-26.4': '26.4',
};

/**
 * The spike's facts, corrected by B909 (see {@link withB909}), with what B901 left out (the spike did not measure it): the torch burnout
 * window, quasi-connectivity of droppers and dispensers, the conductors' full list, the strong
 * power it did not measure, and the spike's own placement (`z`) of each fill reading.
 */
function measuredOnly(spike: JsonObject): JsonObject {
  const copy = structuredClone(spike) as JsonObject & {
    torchBurnout: JsonObject;
    quasiConnectivity: JsonObject;
    strongPower: JsonObject;
    comparator: { fillMeasured: JsonObject[] };
  };
  delete copy.torchBurnout.window;
  delete copy.quasiConnectivity.droppersDispensers;
  delete copy.conductors;
  delete copy.strongPower.notMeasured;
  for (const reading of copy.comparator.fillMeasured) delete reading.z;
  return withB1078(withB909(copy));
}

/**
 * B909's corrections to the spike (plan brief B912), measured by the redstone parity fixture on
 * both versions (`fixtures/redstone-parity/README.md`, "What the RL9 cases found", and the cases
 * `comparator_item_frame`, `item_frame_reading` and `shelf_reading` of its `expectations.json`).
 * The spike's `facts.json` is a record and stays as it was written.
 */
const B909 = {
  /** The spike's `stone` line was its chest read through stone (R6), not a reading of stone. */
  droppedOtherBlocks: ['stone'],
  /** The spike's words for these two, replaced by `comparator.shelf` and `comparator.itemFrame`. */
  droppedNotRead: [/^oak_shelf /, /^item_frame /],
  shelf: {
    readFrom: 'back',
    slotValues: [1, 2, 4],
    stackSizeCounts: false,
    measured: [
      { slots: [0], signal: 1 },
      { slots: [0, 1], signal: 3 },
      { slots: [0, 1, 2], signal: 7 },
    ],
  },
  itemFrame: {
    where: 'through_solid_block',
    frameFacing: 'facing_comparator_way',
    byRotation: [1, 2, 3, 4, 5, 6, 7, 8],
    empty: 0,
  },
} as const;

/** The spike's facts with B909's corrections (see {@link B909}). */
function withB909(copy: JsonObject): JsonObject {
  const comparator = (copy as { comparator: JsonObject }).comparator as JsonObject & {
    otherBlocks: { block: string; holding: unknown[] }[];
    notRead: string[];
  };
  const dropped = comparator.otherBlocks.filter(
    (one) =>
      (B909.droppedOtherBlocks as readonly string[]).includes(one.block) &&
      one.holding.length === 0,
  );
  expect(dropped).toHaveLength(B909.droppedOtherBlocks.length);
  comparator.otherBlocks = comparator.otherBlocks.filter((one) => !dropped.includes(one));
  const words = comparator.notRead.filter((line) =>
    B909.droppedNotRead.some((re) => re.test(line)),
  );
  expect(words).toHaveLength(B909.droppedNotRead.length);
  // The spike's words were unmeasured; B909 measured them.
  for (const line of words) expect(line).toContain('verify at implementation');
  comparator.notRead = comparator.notRead.filter((line) => !words.includes(line));
  comparator.shelf = structuredClone(B909.shelf) as unknown as JsonObject;
  comparator.itemFrame = structuredClone(B909.itemFrame) as unknown as JsonObject;
  return copy;
}

/**
 * Plugin API 1.41.0, part 1 (B1078): R8's sticking and quasi-connectivity words as structured
 * facts, and the parts the `conductors_lever` case of `fixtures/redstone-parity/expectations.json`
 * shows dropping off a moved piston on both versions (a lever on its side, dust on its top, in
 * the tick it turns into a moving piston). The spike's words stay as they were written.
 */
const B1078 = {
  sticking: {
    blocks: ['honey_block', 'slime_block'],
    notTogether: [['honey_block', 'slime_block']],
    immovableNeighbourStopsPush: false,
    pullsGroundBelow: true,
  },
  quasiConnectivity: { parts: ['piston'], wakesOn: ['neighbour_update'] },
  attached: {
    parts: {
      dust: { faces: ['top'], drops: true, dropsAfterTicks: 0 },
      lever: { faces: ['side'], drops: true, dropsAfterTicks: 0 },
    },
  },
} as const;

/** The spike's facts with B1078's structured facts (see {@link B1078}). */
function withB1078(copy: JsonObject): JsonObject {
  const facts = copy as JsonObject & {
    pistons: JsonObject & { sticky: Record<string, string> };
    quasiConnectivity: JsonObject;
  };
  // The words the structured facts come from.
  expect(facts.pistons.sticky.slime_block).toContain('but honey_block');
  expect(facts.pistons.sticky.honey_block).toContain('but slime_block');
  expect(facts.pistons.sticky.immovableNeighbours).toBe('not pulled and do not stop the push');
  expect(facts.quasiConnectivity.actsOnlyOnANeighbourUpdate).toBe(true);
  facts.pistons.sticking = structuredClone(B1078.sticking) as unknown as JsonObject;
  Object.assign(facts.quasiConnectivity, structuredClone(B1078.quasiConnectivity));
  facts.attached = structuredClone(B1078.attached) as unknown as JsonObject;
  return copy;
}

/** `cake[bites=3]` as its block id and properties. */
function parseState(text: string): { id: string; properties: Record<string, string> } {
  const match = /^([a-z0-9_]+)(?:\[(.*)\])?$/.exec(text);
  if (match === null) throw new Error(`not a block state: ${text}`);
  const properties: Record<string, string> = {};
  for (const pair of (match[2] ?? '').split(',').filter((part) => part !== '')) {
    const [name, value] = pair.split('=');
    properties[name ?? ''] = value ?? '';
  }
  return { id: match[1] ?? '', properties };
}

async function spikeFacts(): Promise<{
  targets: Record<string, JsonObject>;
  differences: { where: string }[];
}> {
  return JSON.parse(await readFile(FACTS_URL, 'utf8'));
}

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'redstone facts of %s',
  (id, bundle) => {
    const facts = bundle.target.redstone as RedstoneFacts;

    it('are what the B900 spike measured, but for what it did not and B909 corrected', async () => {
      const spike = (await spikeFacts()).targets[SPIKE_VERSION[id] ?? ''] as JsonObject;
      expect(spike).toBeDefined();
      expect(facts).toEqual(measuredOnly(spike));
      // What was left out is unmeasured in the spike's own words.
      const left = spike as {
        torchBurnout: JsonObject;
        quasiConnectivity: JsonObject;
        strongPower: { notMeasured: string[] };
        conductors: string;
      };
      expect(left.torchBurnout.window).toContain('verify at implementation');
      expect(left.quasiConnectivity.droppersDispensers).toContain('verify at implementation');
      expect(left.conductors).toContain('verify at implementation');
      expect(left.strongPower.notMeasured.join(' ')).toContain('verify at implementation');
      // Plain data: the facts survive the worker hand-over as they are.
      expect(targetFacts(id)?.redstone).toEqual(facts);
    });

    it('lists the tick phases once each, with the pistons in their phases', () => {
      expect(new Set(facts.phases).size).toBe(facts.phases.length);
      expect(facts.phases).toHaveLength(11);
      expect(facts.phases[0]).toBe('player_actions');
      expect(facts.phases).toContain(facts.timing.pistonStartsInPhase);
      expect(facts.phases).toContain(facts.timing.pistonFinishesInPhase);
      expect(facts.phases.indexOf('scheduled_block_ticks')).toBeLessThan(
        facts.phases.indexOf('block_events'),
      );
      expect(facts.updateOrder).toBe('tick_state');
      expect(facts.timing.repeater).toEqual({ 1: 2, 2: 4, 3: 6, 4: 8 });
      expect(facts.pistons.pushLimit).toBe(12);
      expect(Object.keys(facts.parts)).toHaveLength(34);
    });

    it('names only blocks of the vendored block list, with their properties', async () => {
      const blocks = (await readVendoredJson(
        bundle,
        'mcmetaBlocks',
        nodeReadFile,
      )) as VendoredBlocks;
      for (const [family, part] of Object.entries(facts.parts)) {
        expect([...part.blocks].sort(), family).toEqual(part.blocks);
        // The family's properties are every property of its blocks, but `waterlogged` (not a
        // redstone property; the spike left it out), with the values in the game's order.
        const union: Record<string, string[]> = {};
        for (const block of part.blocks) {
          const entry = blocks[block];
          expect(entry, `${family}: ${block}`).toBeDefined();
          for (const [name, values] of Object.entries(entry?.[0] ?? {})) {
            if (name === 'waterlogged') continue;
            if (union[name] !== undefined) expect(values, `${block}.${name}`).toEqual(union[name]);
            union[name] = values;
          }
        }
        expect(part.properties, family).toEqual(union);
      }
      const named = [
        ...facts.pistons.moves,
        ...facts.pistons.breaks,
        ...facts.pistons.willNotMove,
        ...Object.keys(facts.pistons.sticky).filter((key) => key !== 'immovableNeighbours'),
        ...facts.comparator.fillMeasured.map((reading) => reading.container),
      ];
      for (const block of named) expect(blocks[block], block).toBeDefined();
      for (const reading of facts.comparator.otherBlocks) {
        const { id: block, properties } = parseState(reading.block);
        const entry = blocks[block];
        expect(entry, reading.block).toBeDefined();
        for (const [name, value] of Object.entries(properties)) {
          expect(entry?.[0][name], `${reading.block}: ${name}`).toContain(value);
        }
      }
      for (const pose of Object.keys(facts.comparator.copperGolemStatue)) {
        expect(blocks.copper_golem_statue?.[0].copper_golem_pose, pose).toContain(pose);
      }
    });

    it("keeps the comparator's fill readings on its rule", () => {
      expect(facts.comparator.fillMeasured.length).toBeGreaterThan(0);
      for (const reading of facts.comparator.fillMeasured) {
        const fill = reading.count / reading.max / reading.slots;
        const rule = reading.count === 0 ? 0 : Math.floor(1 + 14 * fill);
        expect(reading.signal, JSON.stringify(reading)).toBe(rule);
      }
    });
  },
);

describe('redstone facts across the targets', () => {
  it('differ only where the spike found a difference', async () => {
    const spike = await spikeFacts();
    const [newer, older] = builtInTargets.map((bundle) => bundle.target.redstone);
    expect(newer?.honeySupports).toBe(true);
    expect(older?.honeySupports).toBe(false);
    expect(newer?.parts.jukebox.properties.playlist_mode).toEqual(['true', 'false']);
    expect(older?.parts.jukebox.properties.playlist_mode).toBeUndefined();
    const { playlist_mode: _mode, ...jukebox } = newer?.parts.jukebox.properties ?? {};
    expect({
      ...newer,
      honeySupports: false,
      parts: { ...newer?.parts, jukebox: { ...newer?.parts.jukebox, properties: jukebox } },
    }).toEqual(older);
    expect(spike.differences.map((difference) => difference.where)).toEqual([
      'parts.jukebox.properties',
      'honeySupports',
      'results/server-*.json same_on_both_targets',
    ]);
  });
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'game rule defaults of %s',
  (_id, bundle) => {
    it('give every vanilla rule a value of its kind, within its range', async () => {
      const rules = bundle.target.gameRules;
      const defaults = rules?.defaults ?? {};
      expect(Object.keys(defaults).sort()).toEqual(rules?.vanillaNames);
      const symbols = (await readVendoredJson(bundle, 'vanillaMcdocSymbols', nodeReadFile)) as {
        'mcdoc/dispatcher': Record<
          string,
          Record<string, { kind: string; valueRange?: { min?: number; max?: number } }>
        >;
      };
      type RuleKind = { kind: string; valueRange?: { min?: number; max?: number } };
      const kinds: Record<string, RuleKind> =
        symbols['mcdoc/dispatcher']['minecraft:game_rule'] ?? {};
      // The vendored mcdoc lacks this one rule on both targets; `gamerule` answers it with
      // `true` or `false`.
      const notInMcdoc: Record<string, RuleKind> = {
        show_advancement_messages: { kind: 'boolean' },
      };
      for (const [name, value] of Object.entries(defaults)) {
        const kind = kinds[name] ?? notInMcdoc[name];
        expect(kind, name).toBeDefined();
        if (kind?.kind === 'boolean') {
          expect(typeof value, name).toBe('boolean');
          continue;
        }
        expect(kind?.kind, name).toBe('int');
        expect(Number.isInteger(value), name).toBe(true);
        expect(value as number, name).toBeGreaterThanOrEqual(kind?.valueRange?.min ?? -(2 ** 31));
        expect(value as number, name).toBeLessThanOrEqual(kind?.valueRange?.max ?? 2 ** 31 - 1);
      }
      // The values the games plugin reads back (B890's the sim's former rule defaults in `@msm/sim`).
      expect(defaults).toMatchObject({
        block_drops: true,
        immediate_respawn: false,
        keep_inventory: false,
        natural_health_regeneration: true,
        pvp: true,
        show_advancement_messages: true,
        show_death_messages: true,
        max_entity_cramming: 24,
        max_block_modifications: 32768,
        random_tick_speed: 3,
      });
    });
  },
);
