/**
 * B1091: item frames hung, used and hit by hand, and coming down at their check (ADR 0138 D20 as
 * amended; the B1184 probe's R41 to R45). Each case of the probe's `cases-frames-hand.json`,
 * `cases-frames-items.json` and `cases-frames-down.json` is played tick for tick through the
 * redstone engine and `frames.ts`' hand on each built-in target's own facts, in the probe's first
 * run (`A0`: place A, no turn), and compared with what the game recorded: every frame's state at
 * the end of each tick, the comparators behind them while they stand, the game events sent from
 * a frame's point (names, ticks, positions and sources) and, for the hand cases, the frame's
 * sound events. Dropped items (survival's drops and their bounces) are left out, as the probe
 * marks them; the sculk sensor's own events are B1089's. One `it` a case and target.
 */

import { readFile } from 'node:fs/promises';
import type { PreviewFacts, RedstoneFacts, RedstonePhaseName, Target } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import {
  type FrameHandOutcome,
  frameSound,
  hangFrameByHand,
  hitFrameByHand,
  isGlowFrame,
  useFrameByHand,
} from '../../src/redstone/frames.js';
import {
  createRedstoneEngine,
  type RedstoneEngineImpl,
  RedstoneFactsIndex,
  type RedstoneGameEventSource,
} from '../../src/redstone/index.js';
import type { RedstoneChangeCause, RedstoneFrameFacing } from '../../src/redstone/types.js';
import type { BlockPos, BlockState, Vec3 } from '../../src/types.js';
import { SimWorld } from '../../src/world/sim-world.js';
import { redstoneOf, targetsWith } from '../targets-with.js';

const RESULTS = new URL('../../../../docs/reference/spikes/b1184/results/', import.meta.url);

/** Where the probe's 0, 0, 0 stands in the test's area (its floor is at y 0). */
const O: BlockPos = { x: 4, y: 1, z: 4 };

type ProbeEvent = [number, string, string, [number, number, number], string, string | null];

interface ProbeVariant {
  runs: string[];
  data: {
    entities: [number, string][];
    events: ProbeEvent[];
    sounds: [number, string, [number, number, number]][];
    watch: Record<string, [number, string][]>;
    notes: Record<string, [number, string][]>;
  };
}

interface ProbeCase {
  name: string;
  about: string;
  variants: ProbeVariant[];
}

const targets: readonly Target[] = await targetsWith(redstoneOf);

async function cases(id: string, file: string): Promise<ProbeCase[]> {
  const text = await readFile(new URL(`${id}/${file}`, RESULTS), 'utf8');
  return (JSON.parse(text) as { cases: ProbeCase[] }).cases;
}

/** The probe's first run of a case (`A0`). */
function firstRun(one: ProbeCase): ProbeVariant {
  const found = one.variants.find((variant) => variant.runs.includes('A0'));
  if (found === undefined) throw new Error(`${one.name} has no run A0`);
  return found;
}

const at = (x: number, y: number, z: number): BlockPos => ({ x: O.x + x, y: O.y + y, z: O.z + z });
const block = (name: string, properties: Record<string, string> = {}): BlockState => ({
  name: `minecraft:${name}`,
  properties,
});
const COMPARATOR = block('comparator', { facing: 'west', mode: 'compare', powered: 'false' });

/** One frame as the probe writes it: `item_frame -1,0,0 west stone 3` in probe coordinates. */
function probeFrames(snapshot: string): string[] {
  const out: string[] = [];
  for (const part of snapshot.split('; ')) {
    const m =
      /^(glow_item_frame|item_frame) at (-?\d+),(-?\d+),(-?\d+) facing (\w+) item (\S+) rotation (\d+)$/.exec(
        part,
      );
    if (m === null) continue;
    const item = m[6] === '-' ? '-' : (m[6] as string).replace(/x\d+$/, '');
    out.push(`${m[1]} ${m[2]},${m[3]},${m[4]} ${m[5]} ${item} ${m[7]}`);
  }
  return out.sort();
}

const round = (n: number): number => Math.round(n * 1000) / 1000;
const sourceName = (source: RedstoneGameEventSource | undefined): string =>
  source === undefined
    ? '-'
    : source.kind === 'player'
      ? 'Pat'
      : source.kind === 'thing'
        ? (source.thing ?? 'thing')
        : 'mob';

/** An area on a stone floor with an engine over it and a recorder of the frames' events. */
async function area(target: Target) {
  const facts = target.redstone as RedstoneFacts;
  const preview = (await target.loadPreviewFacts?.()) as PreviewFacts;
  const hand = preview.frames;
  if (hand === undefined) throw new Error(`${target.id} has no frame facts`);
  const world = new SimWorld(8, 4, 100);
  for (let x = 0; x < 8; x += 1) {
    for (let z = 0; z < 100; z += 1) world.set({ x, y: 0, z }, block('stone'));
  }
  const engine = createRedstoneEngine({
    facts,
    world,
    startTick: -20,
    previewFacts: () => preview,
  }) as RedstoneEngineImpl;
  const index = new RedstoneFactsIndex(facts);
  const events: string[] = [];
  const sent = engine.gameEvent.bind(engine);
  engine.gameEvent = (name, point, source, affected) => {
    events.push(eventKey(engine.stamp, name, point, sourceName(source)));
    sent(name, point, source, affected);
  };
  const sounds: string[] = [];
  const heard = (outcome: FrameHandOutcome) => {
    if (outcome.sound !== undefined) sounds.push(`${engine.stamp} ${outcome.sound}`);
  };
  const put = (pos: BlockPos, state: BlockState | null, cause?: RedstoneChangeCause) => {
    const before = world.get(pos);
    if (world.set(pos, state)) {
      engine.onBlockChanged(pos, before ?? undefined, state ?? undefined, cause);
      engine.commandDone?.();
    }
  };
  const actor = { sneaking: false };
  /** Hangs a frame by hand on `face` of the block at `pos` (probe coordinates). */
  const hang = (pos: BlockPos, face: RedstoneFrameFacing, glow: boolean) => {
    const behind = world.get(pos);
    const cell = { x: pos.x + FACE[face].x, y: pos.y + FACE[face].y, z: pos.z + FACE[face].z };
    if (behind === null || engine.frameAt(cell, face) !== undefined) return;
    if (index.frameHangs(behind, face, preview, []) !== true) return;
    heard(hangFrameByHand(engine, hand, cell, face, glow, actor));
  };
  const use = (cell: BlockPos, item: string | undefined) =>
    heard(useFrameByHand(engine, hand, cell, 'west', item, actor));
  const hit = (cell: BlockPos) => heard(hitFrameByHand(engine, hand, cell, 'west', actor));
  /** The frames now, as {@link probeFrames} writes them. */
  const frames = (): string[] =>
    engine
      .frames()
      .map(
        (frame) =>
          `${isGlowFrame(frame) ? 'glow_item_frame' : 'item_frame'} ${frame.pos.x - O.x},${frame.pos.y - O.y},${frame.pos.z - O.z} ${frame.facing} ${frame.item?.replace(/^minecraft:/, '') ?? '-'} ${frame.rotation}`,
      )
      .sort();
  /** Runs the tick labelled `label`; `during` runs in its player actions. */
  const tick = (during?: () => void) => {
    for (const phase of facts.phases as readonly RedstonePhaseName[]) {
      engine.tick(phase);
      if (phase === 'player_actions') during?.();
    }
  };
  return {
    facts,
    preview,
    hand,
    world,
    engine,
    events,
    sounds,
    actor,
    put,
    hang,
    use,
    hit,
    frames,
    tick,
  };
}

const FACE: Readonly<Record<RedstoneFrameFacing, BlockPos>> = {
  down: { x: 0, y: -1, z: 0 },
  up: { x: 0, y: 1, z: 0 },
  north: { x: 0, y: 0, z: -1 },
  south: { x: 0, y: 0, z: 1 },
  west: { x: -1, y: 0, z: 0 },
  east: { x: 1, y: 0, z: 0 },
};

function eventKey(tick: number, name: string, point: Vec3, source: string): string {
  return `${tick} ${name} ${round(point.x - O.x)},${round(point.y - O.y)},${round(point.z - O.z)} ${source}`;
}

/** The probe's events sent from a frame's point (the face's plane less 0.031). */
function frameEvents(variant: ProbeVariant): string[] {
  return variant.data.events
    .filter((event) => Math.abs(event[3][0] + 0.031) < 1e-6)
    .map(
      ([tick, , name, p, source]) =>
        `${tick} ${name} ${round(p[0])},${round(p[1])},${round(p[2])} ${source}`,
    );
}

/** The frames' states the probe recorded, carried forward to every tick up to `end`. */
function framesByTick(variant: ProbeVariant, end: number): Map<number, string[]> {
  const out = new Map<number, string[]>();
  let now: string[] = [];
  const changes = new Map(variant.data.entities.map(([tick, text]) => [tick, text]));
  for (let t = -20; t <= end; t += 1) {
    const text = changes.get(t);
    if (text !== undefined) now = probeFrames(text);
    out.set(t, now);
  }
  return out;
}

/**
 * The comparator readings the probe watched at `key` while it stood, carried forward: tick to
 * output. A comparator washed away (the water lane) is compared only up to then.
 */
function comparatorByTick(watch: [number, string][], end: number): Map<number, number> {
  const out = new Map<number, number>();
  const changes = new Map(watch);
  let now: number | undefined;
  for (let t = -20; t <= end; t += 1) {
    const text = changes.get(t);
    if (text !== undefined) {
      const m = /out=(\d+)$/.exec(text);
      if (m === null) break;
      now = Number(m[1]);
    }
    if (now !== undefined) out.set(t, now);
  }
  return out;
}

/** Compares a run with the probe at the end of every tick. */
function compare(
  run: Awaited<ReturnType<typeof area>>,
  label: number,
  expectedFrames: Map<number, string[]>,
  comparators: readonly { pos: BlockPos; readings: Map<number, number> }[],
  wrong: string[],
): void {
  const frames = run.frames();
  const want = expectedFrames.get(label) ?? [];
  if (frames.join('|') !== want.join('|')) {
    wrong.push(`${label} frames ${frames.join('|')} want ${want.join('|')}`);
  }
  for (const { pos, readings } of comparators) {
    const reading = readings.get(label);
    if (reading === undefined) continue;
    const output = run.engine.strengthOf(pos);
    if (output !== reading)
      wrong.push(`${label} comparator ${pos.z - O.z} ${output} want ${reading}`);
  }
}

/** What one probe action says: `13 hit hand=- sneaking`. */
function parseAction(text: string): { verb: string; hand?: string; sneaking: boolean } {
  const m = /^\d+ (\w+) hand=(\S+)( sneaking)?$/.exec(text);
  if (m === null) throw new Error(`unread action ${text}`);
  const hand = m[2] === '-' ? undefined : `minecraft:${(m[2] as string).replace(/x\d+$/, '')}`;
  return {
    verb: m[1] as string,
    ...(hand === undefined ? {} : { hand }),
    sneaking: m[3] !== undefined,
  };
}

describe.each(targets.map((one) => one.id))('item frames by hand on %s (R42, R44)', (id) => {
  const target = targets.find((one) => one.id === id) as Target;
  for (const name of [
    'hand_item_frame_creative',
    'hand_item_frame_survival',
    'hand_glow_item_frame_creative',
    'hand_glow_item_frame_survival',
  ]) {
    it(`plays ${name} as the game did`, async () => {
      const probe = (await cases(id, 'cases-frames-hand.json')).find((one) => one.name === name);
      if (probe === undefined) throw new Error(`no case ${name}`);
      const variant = firstRun(probe);
      const run = await area(target);
      const glow = name.includes('glow');
      run.put(at(0, 0, 0), block('stone'));
      run.put(at(1, 0, 0), COMPARATOR);
      run.engine.settle([at(0, 0, 0), at(1, 0, 0)]);
      const actions = new Map(
        (variant.data.notes.action ?? []).map(([tick, text]) => [tick, parseAction(text)]),
      );
      const end = 1000;
      const expected = framesByTick(variant, end);
      const comparators = [
        { pos: at(1, 0, 0), readings: comparatorByTick(variant.data.watch['1,0,0'] ?? [], end) },
      ];
      const wrong: string[] = [];
      const cell = at(-1, 0, 0);
      for (let label = -20; label <= end; label += 1) {
        const action = actions.get(label);
        run.tick(
          action === undefined
            ? undefined
            : () => {
                run.actor.sneaking = action.sneaking;
                if (action.verb === 'place') run.hang(at(0, 0, 0), 'west', glow);
                else if (action.verb === 'use') run.use(cell, action.hand);
                else if (action.verb === 'hit') run.hit(cell);
              },
        );
        compare(run, label, expected, comparators, wrong);
      }
      expect(wrong.slice(0, 10)).toEqual([]);
      expect(run.events).toEqual(frameEvents(variant));
      const sounds = variant.data.sounds
        .filter(([, sound]) => sound.includes('item_frame'))
        .map(([tick, sound]) => `${tick} ${sound}`);
      expect(run.sounds).toEqual(sounds);
    }, 60_000);
  }
});

describe.each(targets.map((one) => one.id))('items in a frame on %s (R45)', (id) => {
  const target = targets.find((one) => one.id === id) as Target;
  it('turns every item the probe tried through the same steps', async () => {
    const [probe] = await cases(id, 'cases-frames-items.json');
    if (probe === undefined) throw new Error('no items case');
    const variant = firstRun(probe);
    const items = [
      'stone',
      'filled_map',
      'map',
      'compass',
      'clock',
      'player_head',
      'shield',
      'white_banner',
      'item_frame',
      'recovery_compass',
    ];
    const run = await area(target);
    const lanes = items.map((_, k) => 4 * k);
    for (const z of lanes) {
      run.put(at(0, 0, z), block('stone'));
      run.put(at(1, 0, z), COMPARATOR);
    }
    run.engine.settle(lanes.flatMap((z) => [at(0, 0, z), at(1, 0, z)]));
    const end = 40;
    const expected = framesByTick(variant, end);
    const comparators = lanes.map((z) => ({
      pos: at(1, 0, z),
      readings: comparatorByTick(variant.data.watch[`1,0,${z}`] ?? [], end),
    }));
    const wrong: string[] = [];
    for (let label = -20; label <= end; label += 1) {
      run.tick(() => {
        lanes.forEach((z, k) => {
          if (label === 0) run.hang(at(0, 0, z), 'west', false);
          else if (label === 2) run.use(at(-1, 0, z), `minecraft:${items[k]}`);
          else if (label >= 4 && label <= 22 && label % 2 === 0) run.use(at(-1, 0, z), undefined);
        });
      });
      compare(run, label, expected, comparators, wrong);
    }
    expect(wrong.slice(0, 10)).toEqual([]);
    expect([...run.events].sort()).toEqual(frameEvents(variant).sort());
  }, 60_000);
});

describe.each(targets.map((one) => one.id))('item frames coming down on %s (R43)', (id) => {
  const target = targets.find((one) => one.id === id) as Target;
  it('comes down only at its check, the comparator following the block at once', async () => {
    const [probe] = await cases(id, 'cases-frames-down.json');
    if (probe === undefined) throw new Error('no coming down case');
    const variant = firstRun(probe);
    const run = await area(target);
    const lanes = Array.from({ length: 16 }, (_, k) => k);
    /** The block a lane's frame hangs on (lane 13's was pushed one on before the case). */
    const behind = (k: number): number => 6 * k + (k === 13 ? 1 : 0);
    const built: BlockPos[] = [];
    const build = (pos: BlockPos, state: BlockState) => {
      run.put(pos, state);
      built.push(pos);
    };
    for (const k of lanes) {
      build(at(0, 0, behind(k)), block('stone'));
      build(at(1, 0, behind(k)), COMPARATOR);
    }
    // Lane 12 pushes its block away and back; lane 13 pulled it away (its piston out at the start).
    build(at(0, 0, 71), block('sticky_piston', { extended: 'false', facing: 'south' }));
    build(at(0, 0, 76), block('redstone_block'));
    build(at(0, 0, 77), block('sticky_piston', { extended: 'true', facing: 'south' }));
    build(at(0, 0, 78), block('piston_head', { facing: 'south', short: 'false', type: 'sticky' }));
    run.engine.settle(built);
    const changes = new Map<number, (() => void)[]>();
    const on = (tick: number, then: () => void) => {
      changes.set(tick, [...(changes.get(tick) ?? []), then]);
    };
    for (const [key, list] of Object.entries(variant.data.notes)) {
      const lane = /^lane (\d+)$/.exec(key);
      if (lane === null) continue;
      const k = Number(lane[1]);
      const pos = at(0, 0, behind(k));
      for (const [tick, what] of list) {
        on(tick, () => {
          switch (what) {
            case 'pat_breaks':
            case 'level_destroy':
              run.put(pos, null, 'block_destroy');
              break;
            case 'piston_push':
              run.put(at(0, 0, 70), block('redstone_block'), 'command');
              break;
            case 'piston_pull':
              run.put(at(0, 0, 76), null, 'command');
              break;
            default: {
              const into = /^(?:late_frame_)?setblock_(\w+)$/.exec(what)?.[1] ?? 'air';
              run.put(pos, into === 'air' ? null : setBlockState(into), 'command');
            }
          }
        });
      }
    }
    on(60, () => run.put(at(0, 0, 70), null, 'command'));
    // The water lane's water washes the cobweb of lane 8 away at 49 in the game; the engine's
    // flow does not break a cobweb it reaches (a gap of the flow, not of the frames: B1091's
    // report), so the game's change is played as it recorded it.
    on(49, () => run.put(at(0, 0, 48), block('water', { level: '6' }), 'block_destroy'));
    for (const k of lanes) {
      const first = k === 14 ? 7 : 0;
      const cell = at(-1, 0, behind(k));
      on(first, () => run.hang(at(0, 0, behind(k)), 'west', false));
      on(first + 2, () => run.use(cell, 'minecraft:stone'));
    }
    const end = 320;
    const expected = framesByTick(variant, end);
    const comparators = lanes.map((k) => ({
      pos: at(1, 0, behind(k)),
      readings: comparatorByTick(variant.data.watch[`1,0,${behind(k)}`] ?? [], end),
    }));
    const wrong: string[] = [];
    for (let label = -20; label <= end; label += 1) {
      const due = changes.get(label);
      run.tick(
        due === undefined
          ? undefined
          : () => {
              for (const then of due) then();
            },
      );
      compare(run, label, expected, comparators, wrong);
    }
    expect(wrong.slice(0, 10)).toEqual([]);
    expect([...run.events].sort()).toEqual(frameEvents(variant).sort());
    // A frame falling plays the frame's break sound (R44), from the target's facts.
    expect(frameSound(run.hand, 'fall', { pos: at(0, 0, 0), facing: 'west', rotation: 0 })).toBe(
      'entity.item_frame.break',
    );
  }, 60_000);
});

/** The state a lane's `setblock_<what>` puts there. */
function setBlockState(what: string): BlockState {
  switch (what) {
    case 'oak_fence':
      return block('oak_fence', {
        east: 'false',
        north: 'false',
        south: 'false',
        waterlogged: 'false',
        west: 'false',
      });
    case 'oak_slab':
      return block('oak_slab', { type: 'bottom', waterlogged: 'false' });
    case 'water':
      return block('water', { level: '0' });
    default:
      return block(what);
  }
}
