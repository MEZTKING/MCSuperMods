import { readFile } from 'node:fs/promises';
import type {
  RedstoneAttachedCarrier,
  RedstoneAttachedKind,
  RedstoneAttachedPlace,
  RedstoneFacts,
  RedstoneProjectPushFacts,
  RedstonePullOutcome,
  RedstonePushOutcome,
  RedstonePushSweepFacts,
} from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { builtInTargets as allTargets, readVendoredJson, targetFacts } from '../src/index';

// The current targets: an older one (ADR 0158 A1) leaves these measured facts out, as its own
// target test says.
const builtInTargets = allTargets.filter((bundle) => bundle.target.support !== 'older');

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
  return withB1083(withB1078(withB909(copy)));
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

/**
 * Plugin API 1.42.0 (B1083): what the B1076 spike measured (`docs/reference/spikes/b1076/`, R25 to
 * R40; ADR 0138 "The spike's answers"), with B900's recovery words and priority note corrected
 * (R33, R34). The sweep and the attached parts are checked against the spike's files below
 * ({@link sweepFromFiles}, the attached traces); here they are taken from the facts.
 */
const B1083 = {
  priorities: {
    note: 'lower runs first among ticks due in the same game tick, then the order they were scheduled; the values are `rules` (B1076 R34)',
    rules: [
      { part: 'repeater', when: 'facing_diode', priority: -3 },
      { part: 'repeater', when: 'turning_on', priority: -1 },
      { part: 'comparator', when: 'facing_diode', priority: -1 },
      { when: 'otherwise', priority: 0 },
    ],
  },
  torchBurnout: {
    recovery:
      'lights again by itself 160 ticks after the off that burnt it out, if its block is unpowered; neighbour changes do not light it earlier',
    windowTicks: 60,
    relightsBySelf: true,
  },
  sticking: {
    immovableInTheWayStopsPush: true,
    structureCountsTowardLimit: true,
    breakingBlocksCount: false,
    blockedByMovingBlockRetries: false,
    pullDragsRetractedPistons: true,
  },
  quasiConnectivity: {
    parts: ['dispenser', 'dropper', 'piston'],
    wokenBy: [
      'block_placed_or_broken_beside',
      'block_placed_or_broken_above',
      'dust_beside_changes',
      'note_block_beside_played',
    ],
    notWokenBy: [
      'block_beside_the_block_above',
      'observer_beside_firing_elsewhere',
      'lamp_beside',
      'diagonal_block',
    ],
    headPassesUpdates: true,
  },
  fluidFlow: {
    water: { delay: 5, levelStep: 1, reach: 7, fallingLevel: 8 },
    lava: { delay: 30, levelStep: 2, reach: 3 },
    phase: 'fluid_ticks',
    after: 'scheduled_block_ticks',
    infiniteWater: true,
    waterloggedAreSources: true,
    washesAway: [
      'comparator',
      'dandelion',
      'lever',
      'redstone_torch',
      'redstone_wire',
      'repeater',
      'stone_button',
      'tripwire',
      'tripwire_hook',
      'white_carpet',
    ],
    stops: [
      'detector_rail',
      'iron_chain',
      'ladder',
      'lantern',
      'lightning_rod',
      'oak_door',
      'oak_sign',
      'oak_trapdoor',
      'observer',
      'rail',
      'scaffolding',
      'sculk_sensor',
      'stone_pressure_plate',
    ],
  },
  things: {
    itemFallFrom2Ticks: 9,
    arrowToPlateTicks: 3,
    arrowToButtonTicks: 4,
    arrowToTargetTicks: 2,
    targetArrowTicks: 20,
    plateRecheckTicks: 20,
    buttonArrowRecheckTicks: 30,
    mobBodyTicks: 20,
    tntFuseTicks: 79,
    lightningRodTicks: 8,
    itemsPress: [
      'heavy_weighted_pressure_plate',
      'light_weighted_pressure_plate',
      'oak_pressure_plate',
    ],
  },
  vibrations: {
    range: 8,
    calibratedRange: 16,
    delayAfterDistance: -1,
    powerByDistance: [14, 12, 10, 8, 6, 4, 2, 1],
    power: 'max(1, 15 - floor(distance * 15 / range))',
    activeTicks: 30,
    calibratedActiveTicks: 10,
    cooldownTicks: 10,
    woolOnLineBlocks: true,
    heard: [
      'block_destroy',
      'block_place_by_player',
      'lever',
      'piston',
      'note_block',
      'door',
      'trapdoor',
    ],
    notHeard: ['set_without_event', 'command', 'dust', 'lamp', 'repeater', 'dispenser'],
    calibratedInputFrom: 'back',
  },
} as const;

/** The facts of the target being compared, for the sweep and attached parts (checked below). */
let compared: RedstoneFacts | undefined;

/** The spike's facts with B1083's (see {@link B1083}). */
function withB1083(copy: JsonObject): JsonObject {
  const facts = copy as JsonObject & {
    priorities: JsonObject;
    torchBurnout: JsonObject & { recovery: string };
    pistons: JsonObject & { sticking: JsonObject };
    quasiConnectivity: JsonObject;
    attached: JsonObject;
  };
  // B900's words that R33 and R34 found wrong or incomplete.
  expect(facts.torchBurnout.recovery).toContain('next neighbour change');
  expect(facts.priorities.note).toContain('verify at implementation');
  Object.assign(facts.priorities, structuredClone(B1083.priorities));
  Object.assign(facts.torchBurnout, structuredClone(B1083.torchBurnout));
  Object.assign(facts.pistons.sticking, structuredClone(B1083.sticking));
  facts.pistons.sweep = structuredClone(compared?.pistons.sweep) as unknown as JsonObject;
  Object.assign(facts.quasiConnectivity, structuredClone(B1083.quasiConnectivity));
  facts.attached.outcomes = structuredClone(compared?.attached?.outcomes) as unknown as JsonObject;
  facts.attached.honeyHoldsParts = compared?.honeySupports;
  facts.fluidFlow = structuredClone(B1083.fluidFlow) as unknown as JsonObject;
  facts.things = structuredClone(B1083.things) as unknown as JsonObject;
  facts.vibrations = structuredClone(B1083.vibrations) as unknown as JsonObject;
  return withB1185(copy);
}

/**
 * The members plugin API 1.48.0 added from the B1184 probe (plan brief B1185): taken from the
 * facts here, as the sweep is above, and checked against the probe's files in
 * `redstone-vibrations.test.ts`.
 */
function withB1185(copy: JsonObject): JsonObject {
  const facts = copy as JsonObject & { vibrations: JsonObject };
  const { events, causeEvents, occluders, dampeners, comparatorReads, resonance, stepCadence } =
    compared?.vibrations ?? {};
  Object.assign(
    facts.vibrations,
    structuredClone({
      events,
      causeEvents,
      occluders,
      dampeners,
      comparatorReads,
      resonance,
      stepCadence,
    }),
  );
  return copy;
}

const SPIKE_RESULTS = new URL('../../../../docs/reference/spikes/b1076/results/', import.meta.url);

async function spikeResult<T>(target: string, file: string): Promise<T> {
  return JSON.parse(await readFile(new URL(`${target}/${file}`, SPIKE_RESULTS), 'utf8')) as T;
}

type SweepOutcome = 'moves' | 'breaks' | 'stays' | 'stays (pops)' | 'air' | 'unplaced';

/** The sweep as the spike's two files give it, in the facts' shape (R30). */
async function sweepFromFiles(target: string): Promise<RedstonePushSweepFacts> {
  const sweep = await spikeResult<{
    count: number;
    registryCount: number;
    exceptions: Record<'breaks' | 'stays' | 'notPulled' | 'notSticky' | 'notTried', string[]>;
    pops: { pull: string[]; slimePull: string[] };
  }>(target, 'push-sweep.json');
  const project = await spikeResult<{
    blocks: Record<string, Record<'push' | 'pull' | 'slimePull', SweepOutcome>>;
  }>(target, 'push-sweep-project.json');
  expect(sweep.count).toBe(sweep.registryCount);
  const pull = (outcome: SweepOutcome) => (outcome === 'stays (pops)' ? 'pops' : outcome);
  const byType: Record<string, RedstoneProjectPushFacts> = {};
  for (const [name, one] of Object.entries(project.blocks)) {
    // The runtime's block types (`b1076:t_<type>`) and the R18 jar's container and machine; its
    // emitter and listener are plain blocks.
    const type =
      name === 'b900:crate'
        ? 'container'
        : name === 'b900:press'
          ? 'machine'
          : name.startsWith('b1076:t_')
            ? name.slice('b1076:t_'.length)
            : undefined;
    if (type === undefined) {
      expect(one, name).toEqual({ push: 'moves', pull: 'moves', slimePull: 'moves' });
      continue;
    }
    byType[type] = {
      push: one.push as RedstonePushOutcome,
      pull: pull(one.pull) as RedstonePullOutcome,
      slimePull: pull(one.slimePull) as RedstonePullOutcome,
    };
  }
  return {
    tried: sweep.count,
    notTried: sweep.exceptions.notTried,
    breaks: sweep.exceptions.breaks,
    stays: sweep.exceptions.stays,
    notPulled: sweep.exceptions.notPulled,
    notSticky: sweep.exceptions.notSticky,
    pops: { pull: [...sweep.pops.pull].sort(), slimePull: [...sweep.pops.slimePull].sort() },
    project: byType,
  };
}

/** The attached families of the spike's cases by the facts' kinds and places (R31). */
const CASE_KIND: Readonly<Record<string, RedstoneAttachedKind>> = {
  lever: 'lever',
  button: 'button',
  torch: 'redstone_torch',
  dust: 'dust',
  repeater: 'repeater',
  comparator: 'comparator',
  rail: 'rail',
  plate: 'plate',
  carpet: 'carpet',
  door: 'door',
  ladder: 'ladder',
  tripwire_hook: 'tripwire_hook',
  sign: 'sign',
  lantern: 'lantern',
};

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
      compared = facts;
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

    it('hold the B1076 registry sweep as push-sweep.json and push-sweep-project.json give it', async () => {
      expect(facts.pistons.sweep).toEqual(await sweepFromFiles(id));
      const blocks = (await readVendoredJson(
        bundle,
        'mcmetaBlocks',
        nodeReadFile,
      )) as VendoredBlocks;
      const sweep = facts.pistons.sweep as RedstonePushSweepFacts;
      expect(sweep.tried).toBe(Object.keys(blocks).length);
      for (const list of [
        sweep.notTried,
        sweep.breaks,
        sweep.stays,
        sweep.notPulled,
        sweep.notSticky,
        sweep.pops.pull,
        sweep.pops.slimePull,
      ]) {
        expect([...list].sort()).toEqual(list);
        for (const block of list) expect(blocks[block], block).toBeDefined();
      }
      for (const block of [...sweep.pops.pull, ...sweep.pops.slimePull]) {
        expect([...sweep.breaks, ...sweep.stays], block).toContain(block);
      }
      // The blocks B900 tried agree with the sweep (D9).
      for (const block of facts.pistons.breaks) expect(sweep.breaks, block).toContain(block);
      for (const block of facts.pistons.willNotMove) expect(sweep.stays, block).toContain(block);
      for (const block of facts.pistons.moves) {
        expect([...sweep.breaks, ...sweep.stays], block).not.toContain(block);
      }
    });

    it('hold what parts on a moved block, slime and honey did in the B1076 attached cases', async () => {
      const outcomes = facts.attached?.outcomes ?? {};
      const blocks = (await readVendoredJson(
        bundle,
        'mcmetaBlocks',
        nodeReadFile,
      )) as VendoredBlocks;
      for (const [kind, one] of Object.entries(outcomes)) {
        expect([...(one?.blocks ?? [])].sort(), kind).toEqual(one?.blocks);
        for (const block of one?.blocks ?? [])
          expect(blocks[block], `${kind}: ${block}`).toBeDefined();
      }
      const cases = await spikeResult<{
        cases: {
          name: string;
          build: [number[], string][];
          meta: { family: string; part: [number, number, number]; where: string }[];
        }[];
      }>(id, 'cases-attached.json');
      const traces = await spikeResult<{
        targets: Record<string, Record<string, { trace: Record<string, Record<string, string>> }>>;
      }>(id, 'traces-attached.json');
      const carriers: Record<string, RedstoneAttachedCarrier> = {
        attached_stone: 'block',
        attached_slime: 'slime_block',
        attached_honey: 'honey_block',
      };
      const found: Record<string, Record<string, Record<string, string>>> = {};
      let lanes = 0;
      for (const one of cases.cases) {
        const carrier = carriers[one.name];
        if (carrier === undefined) continue;
        const trace = traces.targets[id]?.[one.name]?.trace ?? {};
        const ticks = Object.keys(trace)
          .map(Number)
          .sort((a, b) => a - b);
        const at = (tick: number, pos: string): string | undefined => {
          let state: string | undefined;
          for (const t of ticks) if (t <= tick) state = trace[String(t)]?.[pos] ?? state;
          return state;
        };
        const built = new Map(one.build.map(([pos, block]) => [pos.join(','), block]));
        for (const lane of one.meta) {
          const [x, y, z] = lane.part;
          const pos = `${x},${y},${z}`;
          const before = at(-1, pos) ?? built.get(pos)?.replace('minecraft:', '');
          const kind =
            lane.family === 'sign' && lane.where === 'bottom'
              ? 'hanging_sign'
              : (CASE_KIND[lane.family] as string);
          const place =
            lane.where === 'bottom' && (lane.family === 'sign' || lane.family === 'lantern')
              ? 'hanging_below'
              : lane.where;
          const id0 = before?.split('[')[0];
          let outcome: string | undefined;
          if (id0 === undefined || id0 === 'air') {
            outcome = undefined; // It could not stand there (it dropped when built).
          } else {
            expect(outcomes[kind as RedstoneAttachedKind]?.blocks, `${kind}: ${id0}`).toContain(
              id0,
            );
            const gone = at(0, pos)?.split('[')[0] === 'air';
            const after = at(5, pos)?.split('[')[0];
            const ahead = at(5, `${x + 1},${y},${z}`)?.split('[')[0];
            if (place === 'front') outcome = after === id0 ? 'stops_push' : 'breaks';
            else if (!gone) outcome = 'stays';
            else outcome = ahead === id0 ? 'moves' : 'drops';
          }
          lanes++;
          found[kind] ??= {};
          (found[kind] as Record<string, Record<string, string>>)[place] ??= {};
          if (outcome !== undefined) {
            (
              (found[kind] as Record<string, Record<string, string>>)[place] as Record<
                string,
                string
              >
            )[carrier] = outcome;
          }
        }
      }
      expect(lanes).toBe(84);
      const said = Object.fromEntries(
        Object.entries(outcomes).map(([kind, one]) => [kind, one?.places]),
      );
      expect(said).toEqual(found);
      expect(facts.attached?.honeyHoldsParts).toBe(facts.honeySupports);
    });

    it('wash away and stop at the parts water and lava did in water_parts and lava_parts', async () => {
      const fluid = facts.fluidFlow;
      if (fluid === undefined) throw new Error('no fluid facts');
      const cases = await spikeResult<{
        cases: { name: string; meta: { part: string; z: number }[] | null }[];
      }>(id, 'cases-fluids.json');
      const traces = await spikeResult<{
        targets: Record<string, Record<string, { trace: Record<string, Record<string, string>> }>>;
      }>(id, 'traces-fluids.json');
      for (const name of ['water_parts', 'lava_parts']) {
        const lanes = cases.cases.find((one) => one.name === name)?.meta ?? [];
        const trace = traces.targets[id]?.[name]?.trace ?? {};
        const last: Record<string, string> = {};
        for (const tick of Object.keys(trace)
          .map(Number)
          .sort((a, b) => a - b)) {
          Object.assign(last, trace[String(tick)]);
        }
        const washed: string[] = [];
        const stayed: string[] = [];
        for (const lane of lanes) {
          const part = lane.part.split('[')[0] as string;
          const now = last[`1,0,${lane.z}`]?.split('[')[0];
          if (now === part) stayed.push(part);
          else {
            expect(now, `${name}: ${part}`).toBe(name === 'water_parts' ? 'water' : 'lava');
            washed.push(part);
          }
        }
        expect(washed.sort(), name).toEqual(fluid.washesAway);
        expect(stayed.sort(), name).toEqual(fluid.stops);
      }
    });

    it('keep the spike numbers on their measured rules', () => {
      // R33: 8 offs over 56 ticks burn a torch out, over 63 do not.
      expect(facts.torchBurnout.windowTicks).toBeGreaterThan(56);
      expect(facts.torchBurnout.windowTicks).toBeLessThan(63);
      // R38: the power by distance follows the words' rule.
      const vibrations = facts.vibrations;
      expect(vibrations?.powerByDistance).toHaveLength(vibrations?.range ?? 0);
      vibrations?.powerByDistance.forEach((power, i) => {
        expect(power).toBe(Math.max(1, 15 - Math.floor(((i + 1) * 15) / vibrations.range)));
      });
      // R26: droppers and dispensers, not the crafter.
      expect(facts.quasiConnectivity.parts).not.toContain('crafter');
      for (const family of facts.quasiConnectivity.parts ?? []) {
        expect(facts.parts[family], family).toBeDefined();
      }
      for (const block of [
        ...(facts.things?.itemsPress ?? []),
        ...(facts.fluidFlow?.washesAway ?? []),
      ]) {
        expect(block).not.toContain(':');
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
    // B1083: honey holds parts on the newer target only (R40), and its sweep has the 25 blocks new
    // in it (22 move; three break) and two mushrooms that no longer pop off when pulled.
    expect(newer?.attached?.honeyHoldsParts).toBe(true);
    expect(older?.attached?.honeyHoldsParts).toBe(false);
    const newerSweep = newer?.pistons.sweep as RedstonePushSweepFacts;
    const olderSweep = older?.pistons.sweep as RedstonePushSweepFacts;
    expect(newerSweep.tried - olderSweep.tried).toBe(25);
    expect(newerSweep.breaks.filter((one) => !olderSweep.breaks.includes(one))).toEqual([
      'brittle_ice',
      'ice_crystal',
      'icicle',
    ]);
    expect(olderSweep.breaks.filter((one) => !newerSweep.breaks.includes(one))).toEqual([]);
    expect(newerSweep.stays).toEqual(olderSweep.stays);
    for (const mode of ['pull', 'slimePull'] as const) {
      expect(olderSweep.pops[mode].filter((one) => !newerSweep.pops[mode].includes(one))).toEqual([
        'brown_mushroom',
        'red_mushroom',
      ]);
    }
    // On honey, where a part cannot stand on the older target, the newer has it do what it does
    // on a moved block; nothing else differs.
    const honeyless = structuredClone(newer?.attached?.outcomes ?? {});
    let standsOnlyOnNewer = 0;
    for (const [kind, one] of Object.entries(honeyless)) {
      for (const [place, outcomes] of Object.entries(one?.places ?? {})) {
        const was =
          older?.attached?.outcomes?.[kind as RedstoneAttachedKind]?.places[
            place as RedstoneAttachedPlace
          ];
        if (was?.honey_block !== undefined) continue;
        const now = outcomes as Partial<Record<RedstoneAttachedCarrier, string>>;
        expect(now.honey_block, `${kind} ${place}`).toBe(now.block);
        delete now.honey_block;
        standsOnlyOnNewer++;
      }
    }
    expect(standsOnlyOnNewer).toBeGreaterThan(0);
    expect(newer?.parts.jukebox.properties.playlist_mode).toEqual(['true', 'false']);
    expect(older?.parts.jukebox.properties.playlist_mode).toBeUndefined();
    const { playlist_mode: _mode, ...jukebox } = newer?.parts.jukebox.properties ?? {};
    expect({
      ...newer,
      honeySupports: false,
      parts: { ...newer?.parts, jukebox: { ...newer?.parts.jukebox, properties: jukebox } },
      pistons: { ...newer?.pistons, sweep: olderSweep },
      attached: { ...newer?.attached, honeyHoldsParts: false, outcomes: honeyless },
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
