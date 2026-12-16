import { readFile } from 'node:fs/promises';
import type {
  PreviewFacts,
  RedstoneChangeCause,
  RedstoneFacts,
  RedstoneItemFrameAction,
  RedstoneItemFrameHandFacts,
  Target,
} from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { builtInTargets as allTargets } from '../src/index';

// The current targets: an older one (ADR 0158 A1) leaves these measured facts out, as its own
// target test says.
const builtInTargets = allTargets.filter((bundle) => bundle.target.support !== 'older');

/**
 * Plugin API 1.48.0's facts (ADR 0138 D23 as amended; plan brief B1185) against what the B1184
 * probe measured on each built-in target (`docs/reference/spikes/b1184/results/<target>/`): the
 * game event table and its tags (R46), what each engine change sends (R47), the comparator beside
 * a sensor (R53), resonance (R55), and in the lazy preview facts item frames by hand (R41 to R45)
 * and the flip list of the
 * hanging rule (R41).
 */

const RESULTS = new URL('../../../../docs/reference/spikes/b1184/results/', import.meta.url);

/** A target's preview facts, loaded on first use (`Target.loadPreviewFacts`). */
async function previewOf(target: Target): Promise<PreviewFacts> {
  const load = target.loadPreviewFacts;
  if (load === undefined) throw new Error(`${target.id} has no loadPreviewFacts`);
  return load();
}

async function result<T>(target: string, file: string): Promise<T> {
  return JSON.parse(await readFile(new URL(`${target}/${file}`, RESULTS), 'utf8')) as T;
}

interface Registry {
  events: {
    name: string;
    frequency: number;
    radius: number;
    vibrations: boolean;
    ignoreSneaking: boolean;
  }[];
  eventTags: Record<string, string[]>;
  blockTags: Record<string, string[]>;
  itemTags: Record<string, string[]>;
  resonanceByFrequency: Record<string, string>;
}

/** An event the probe recorded: tick, phase, name, position, source, affected state. */
type ProbeEvent = [number, string, string, [number, number, number], string, string | null];
/** A sound the probe heard: tick, sound event, position. */
type ProbeSound = [number, string, [number, number, number]];

interface ProbeCase {
  name: string;
  variants: {
    data: {
      events?: ProbeEvent[];
      sounds?: ProbeSound[];
      watch?: Record<string, [number, string][]>;
      entities?: [number, string][];
    };
  }[];
}

interface ProbeCases {
  cases: ProbeCase[];
}

/** The first run's data of a case (the cases used here are the same in every run). */
function caseData(cases: ProbeCases, name: string): ProbeCase['variants'][number]['data'] {
  const found = cases.cases.find((one) => one.name === name);
  if (found === undefined) throw new Error(`No probe case ${name}`);
  return found.variants[0]?.data ?? {};
}

/** The events of a case a sensor could hear, without the sensor's own clicking. */
function heardEvents(data: { events?: ProbeEvent[] }): ProbeEvent[] {
  return (data.events ?? []).filter(([, , name]) => name !== 'sculk_sensor_tendrils_clicking');
}

/** The probe's change case for each settled engine change (R47). */
const CHANGE_CASES: Readonly<Partial<Record<RedstoneChangeCause, string>>> = {
  block_destroy: 'change_break_by_player',
  block_place_by_player: 'change_place_by_player',
  lever: 'change_lever',
  piston: 'change_piston',
  note_block: 'change_note_block_use',
  door: 'change_door_by_hand',
  trapdoor: 'change_trapdoor_by_hand',
  set_without_event: 'change_place_set_block',
  dust: 'change_dust',
  lamp: 'change_lamp',
  repeater: 'change_repeater',
  dispenser: 'change_dispenser_empty',
  command: 'change_setblock_command',
};

/** The tick of each hand action in the probe's `hand_<frame>_creative` case (R42, R44). */
const HAND_TICKS: Readonly<Record<Exclude<RedstoneItemFrameAction, 'fall'>, number>> = {
  hang: 0,
  fill: 50,
  turn: 100,
  empty: 650,
  take_down: 850,
};

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle.target] as const))(
  'the B1184 facts of %s',
  (id, target) => {
    const redstone = target.redstone as RedstoneFacts;
    const vibrations = redstone.vibrations;
    let frames: RedstoneItemFrameHandFacts | undefined;

    beforeAll(async () => {
      frames = (await previewOf(target)).frames;
    });

    it('keep item frames out of the start-up facts, in the preview facts', () => {
      expect(redstone).not.toHaveProperty('frames');
      expect(frames).toBeDefined();
    });

    it('decode the game event table entry for entry (R46)', async () => {
      const registry = await result<Registry>(id, 'registry.json');
      expect(vibrations?.events).toEqual(
        registry.events.map((one) => ({
          name: one.name,
          frequency: one.frequency,
          radius: one.radius,
          heard: one.vibrations,
          silencedBySneaking: one.ignoreSneaking,
        })),
      );
      const events = vibrations?.events ?? [];
      expect(events).toHaveLength(61);
      expect(events.filter((one) => one.heard).map((one) => one.name)).toEqual(
        [...(registry.eventTags['minecraft:vibrations'] ?? [])].sort(),
      );
      expect(events.filter((one) => one.silencedBySneaking).map((one) => one.name)).toEqual(
        [...(registry.eventTags['minecraft:ignore_vibrations_sneaking'] ?? [])].sort(),
      );
    });

    it('map each settled change to the events the probe recorded (R47)', async () => {
      const changes = await result<ProbeCases>(id, 'cases-events-changes.json');
      const table = new Map((vibrations?.events ?? []).map((one) => [one.name, one]));
      const causeEvents = vibrations?.causeEvents ?? {};
      // `player` is the one cause the probe does not settle: a player's change is what it is.
      expect(Object.keys(causeEvents).sort()).toEqual(Object.keys(CHANGE_CASES).sort());
      for (const [cause, name] of Object.entries(CHANGE_CASES) as [RedstoneChangeCause, string][]) {
        const value = causeEvents[cause];
        const recorded = heardEvents(caseData(changes, name)).map(([, , event]) => event);
        if (value === null) expect(recorded, cause).toEqual([]);
        else if (typeof value === 'string') expect(recorded[0], cause).toBe(value);
        else expect(recorded.slice(0, 2), cause).toEqual([value?.on, value?.off]);
        // Every event a change sends is one a sensor hears.
        const names =
          value === null ? [] : typeof value === 'string' ? [value] : [value?.on, value?.off];
        for (const one of names) expect(table.get(one ?? '')?.heard, `${cause}: ${one}`).toBe(true);
      }
    });

    it('are the tags the probe read: occluders, dampeners and resonators (R46, R52, R55)', async () => {
      const registry = await result<Registry>(id, 'registry.json');
      expect(vibrations?.occluders).toEqual(
        registry.blockTags['minecraft:occludes_vibration_signals'],
      );
      expect(vibrations?.dampeners?.blocks).toEqual(
        registry.blockTags['minecraft:dampens_vibrations'],
      );
      expect(vibrations?.dampeners?.items).toEqual(
        registry.itemTags['minecraft:dampens_vibrations'],
      );
      expect(vibrations?.occluders).toHaveLength(16);
      expect(vibrations?.dampeners?.blocks).toHaveLength(64);
      expect(vibrations?.resonance?.resonators).toEqual(
        registry.blockTags['minecraft:vibration_resonators'],
      );
      const prefix = vibrations?.resonance?.eventPrefix ?? '';
      for (const [frequency, name] of Object.entries(registry.resonanceByFrequency)) {
        expect(name).toBe(`${prefix}${frequency}`);
      }
    });

    it("read a sensor's frequency as the probe's comparators did (R53)", async () => {
      const data = caseData(
        await result<ProbeCases>(id, 'cases-sensors-comparator.json'),
        'comparator_reads_sensor',
      );
      const reads = vibrations?.comparatorReads;
      expect(reads).toBeDefined();
      const watch = data.watch ?? {};
      const comparators = Object.keys(watch).filter((key) => key.startsWith('1,'));
      expect(comparators).toHaveLength(4);
      let checked = 0;
      for (const key of comparators) {
        const z = key.split(',')[2];
        const sensorKey = Object.keys(watch).find(
          (one) => !one.startsWith('1,') && one.split(',')[2] === z,
        );
        const outputs = new Map(
          (watch[key] ?? []).map(([tick, text]) => [tick, Number(/out=(\d+)/.exec(text)?.[1])]),
        );
        for (const [tick, text] of watch[sensorKey ?? ''] ?? []) {
          const frequency = Number(/freq=(\d+)/.exec(text)?.[1]);
          if (text.includes('phase=active')) {
            expect(outputs.get(tick + (reads?.from ?? 0)), `${key} at ${tick}`).toBe(frequency);
            checked += 1;
          } else if (text.includes('phase=cooldown')) {
            expect(outputs.get(tick + (reads?.until ?? 0)), `${key} at ${tick}`).toBe(0);
            checked += 1;
          }
        }
      }
      expect(checked).toBeGreaterThanOrEqual(40);
    });

    it('give the rule of hanging a frame and the frame box (R41)', async () => {
      const r41 = await result<{
        rule: string;
        blocksMixed: Record<string, string>;
      }>(id, 'r41.json');
      const sweep = await result<{
        places: {
          A: {
            extras: {
              boxes: Record<
                string,
                Record<string, { boxInPixelsOfItsCell: number[]; positionInCell: number[] }>
              >;
            };
          };
        };
      }>(id, 'frames-sweep.json');
      expect(r41.rule).toContain(`average >= ${frames?.solidBoundsAverage}`);
      expect(r41.rule).toContain(frames?.solidIfWholeHeight === true ? 'or height >= 1' : '!');
      expect([...(frames?.sideOnly ?? [])].sort()).toEqual(
        Object.entries(r41.blocksMixed)
          .filter(([, faces]) => faces === 'NNYYYY')
          .map(([block]) => block)
          .sort(),
      );
      for (const kind of ['item_frame', 'glow_item_frame']) {
        const down = sweep.places.A.extras.boxes[kind]?.down;
        expect(down?.boxInPixelsOfItsCell, kind).toEqual(frames?.box);
        expect(sweep.places.A.extras.boxes[kind]?.up?.positionInCell[1], kind).toBe(frames?.offset);
      }
    });

    it('turn an item through the steps the probe counted (R42, R45)', async () => {
      const items = await result<ProbeCases>(id, 'cases-frames-items.json');
      const rotations = (items.cases[0]?.variants[0]?.data.entities ?? []).flatMap(([, text]) =>
        [...text.matchAll(/rotation (\d+)/g)].map((m) => Number(m[1])),
      );
      expect(Math.max(...rotations) + 1).toBe(frames?.rotationSteps);
    });

    it('send the events and sounds of each hand action (R44)', async () => {
      const hand = await result<ProbeCases>(id, 'cases-frames-hand.json');
      for (const [kind, member] of [
        ['item_frame', 'sound'],
        ['glow_item_frame', 'glowSound'],
      ] as const) {
        const data = caseData(hand, `hand_${kind}_creative`);
        for (const [action, tick] of Object.entries(HAND_TICKS) as [
          Exclude<RedstoneItemFrameAction, 'fall'>,
          number,
        ][]) {
          const events = heardEvents(data).filter(([at]) => at === tick);
          expect(
            events.map(([, , name]) => name),
            `${kind} ${action}`,
          ).toEqual(frames?.actions[action].events);
          const sounds = (data.sounds ?? []).filter(
            ([at, name]) => at === tick && !name.includes('sculk'),
          );
          expect(
            sounds.map(([, name]) => name),
            `${kind} ${action}`,
          ).toEqual([frames?.actions[action][member]]);
          if (action === 'take_down') {
            const die = events.find(([, , name]) => name === 'entity_die');
            expect(die?.[4] === 'Pat' ? 'player' : die?.[4] === kind ? 'frame' : die?.[4]).toBe(
              frames?.takeDownDieSource,
            );
          }
        }
      }
    });

    it('come down at the checks the probe found, with the fall events (R43, R44)', async () => {
      const data = caseData(await result<ProbeCases>(id, 'cases-frames-down.json'), 'coming_down');
      /** The first tick after `hung` that a frame at `z` is gone from the entity list. */
      const gone = (z: number, hung = 0): number | undefined =>
        (data.entities ?? []).find(
          ([tick, text]) => tick > hung && !text.includes(`frame at -1,0,${z} `),
        )?.[0];
      // Lane 0 (hung at 0, its block broken at 20), lane 5 (block gone at 120) and lane 14 (hung
      // at 7, its block gone at 20).
      expect(gone(0)).toBe(frames?.firstCheck);
      expect((gone(30) ?? 0) - (gone(0) ?? 0)).toBe(frames?.period);
      expect(gone(84, 7)).toBe(7 + (frames?.firstCheck ?? 0));
      const fall = heardEvents(data).filter(
        ([tick, , , at]) => tick === frames?.firstCheck && at[2] === 0.5,
      );
      expect(fall.map(([, , name]) => name)).toEqual(frames?.actions.fall.events);
      expect(fall.every(([, , , , source]) => source === '-')).toBe(true);
      const sound = (data.sounds ?? []).find(
        ([tick, name]) => tick === frames?.firstCheck && name.includes('item_frame'),
      );
      expect(sound?.[1]).toBe(frames?.actions.fall.sound);
    });

    it("decode the lazy flip list to the probe's (R41)", async () => {
      const r41 = await result<{ solidFlips: string[] }>(id, 'r41.json');
      const preview = await previewOf(target);
      expect(preview.solidFlips).toEqual(r41.solidFlips.map((name) => `minecraft:${name}`));
      for (const name of preview.solidFlips ?? []) {
        expect(preview.blockStates.blocks[name], name).toBeDefined();
      }
    });
  },
);

describe('the B1184 facts on both targets', () => {
  it('are the same but for the entity_die source of taking a frame down (R57)', async () => {
    const targetOf = (id: string) =>
      builtInTargets.find((bundle) => bundle.target.id === id)?.target as Target;
    const [older, newer] = [targetOf('mc-26.3'), targetOf('mc-26.4')];
    expect(older.redstone?.vibrations?.events).toEqual(newer.redstone?.vibrations?.events);
    expect(older.redstone?.vibrations?.causeEvents).toEqual(
      newer.redstone?.vibrations?.causeEvents,
    );
    const [a, b] = [await previewOf(older), await previewOf(newer)];
    expect({ ...a?.frames, takeDownDieSource: undefined }).toEqual({
      ...b?.frames,
      takeDownDieSource: undefined,
    });
    expect([a?.frames?.takeDownDieSource, b?.frames?.takeDownDieSource]).toEqual([
      'player',
      'frame',
    ]);
  });
});
