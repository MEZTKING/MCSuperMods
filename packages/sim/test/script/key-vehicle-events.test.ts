/**
 * Key binds and vehicles reach scripts (B1166, ADR 0147 D6): `key.pressed` after a counted
 * press's `msm:on_press`, `key.released` after its `msm:on_release`, and `vehicle.mounted`,
 * `vehicle.dismounted` and `vehicle.destroyed` after the vehicle's own events, through the
 * source's `scriptEvent` route; `vehicle.fired` is said (weapons are not run).
 */
import type { Json, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { type EncodedValue, IDLE_INPUT, type LocalWorldSource } from '../../src/index.js';
import { builtInTargets } from '../lower-fixture.js';
import { scriptedArea, scriptFiles } from './helpers.js';

let target: Target;
beforeAll(async () => {
  target = (await builtInTargets())[0] as Target;
});

const event = (...actions: Json[]): Json => ({ actions });

const BOOST: Json = {
  format: 1,
  default_key: 'key.keyboard.k',
  cooldown_ticks: 20,
  'msm:on_press': 'pressed',
  'msm:on_release': 'released',
  events: {
    pressed: event({ type: 'give_item', item: 'minecraft:stick', count: 1 }),
    released: event({ type: 'give_item', item: 'minecraft:stick', count: 1 }),
  },
};

const KART: Json = {
  format: 1,
  model: { geometry: 'kb:entity/kart', texture: 'kb:entity/kart' },
  movement: { mode: 'ground', max_speed: 0.5 },
  health: { max: 2 },
  weapons: [{ id: 'gun', projectile: 'minecraft:arrow' }],
  events: { in: event({ type: 'give_item', item: 'minecraft:apple', count: 1 }) },
  on_mount: 'in',
};

const SCRIPT = `import { msm } from "msm:runtime";
msm.events.on("key.pressed", (e) => msm.log.info("pressed " + e.key + " by " + e.player.name));
msm.events.on("key.released", (e) => msm.log.info("released " + e.key));
msm.events.on("vehicle.mounted", (e) => msm.log.info("mounted " + e.vehicle.type + " fuel " + e.vehicle.fuel));
msm.events.on("vehicle.dismounted", (e) => msm.log.info("dismounted " + e.vehicle.type));
msm.events.on("vehicle.destroyed", (e) => msm.log.info("destroyed " + e.vehicle.type + " by " + (e.player === undefined ? "nobody" : "a player")));
msm.events.on("vehicle.fired", () => msm.log.info("fired"));`;

function files(): Map<string, string> {
  const out = scriptFiles({ listen: SCRIPT });
  out.set('msm/kb/key_bind/boost.json', JSON.stringify(BOOST));
  out.set('msm/kb/vehicle/kart.json', JSON.stringify(KART));
  out.set(
    'assets/kb/lang/en_us.json',
    JSON.stringify({ 'key.kb.boost': 'Boost', 'entity.kb.kart': 'Kart' }),
  );
  return out;
}

/** A scripted area with the source's route connected, as `LocalWorldSource` connects it. */
function area() {
  const one = scriptedArea(files(), target);
  const { source } = one;
  const sink = (name: string, payload: Readonly<Record<string, EncodedValue>>): void =>
    source.scriptEvent(name, payload);
  source.controls.keys.sendScriptEvents(sink);
  source.vehicles.sendScriptEvents(sink);
  return one;
}

const logged = (texts: readonly string[]): string[] =>
  texts.flatMap((text) => {
    const match = /^The script t:listen logged: (.*)$/.exec(text);
    return match === null ? [] : [match[1] as string];
  });

function placeKart(source: LocalWorldSource): number {
  source.act({
    type: 'use',
    pos: { x: 24, y: -1, z: 30 },
    face: 'up',
    hit: { x: 0.5, y: 1, z: 0.5 },
    item: 'kb:kart',
  });
  const id = source.vehicles.snapshots()[0]?.id;
  if (id === undefined) throw new Error('the kart was not placed');
  return id;
}

describe('key binds reach scripts', () => {
  it('sends key.pressed after on_press and key.released after on_release', () => {
    const { source, texts } = area();
    const from = source.trace.length;
    expect(source.controls.keys.press('key.keyboard.k').fired).toEqual(['kb:boost']);
    source.controls.keys.release('key.keyboard.k');
    const lines = texts(from);
    expect(logged(lines)).toEqual(['pressed kb:boost by Player', 'released kb:boost']);
    // The key bind's own event comes first, then the script's line.
    const own = lines.findIndex((line) => line.startsWith('You pressed Boost (K)'));
    const script = lines.findIndex((line) => line.includes('logged: pressed'));
    expect(own).toBeGreaterThanOrEqual(0);
    expect(script).toBeGreaterThan(own);
  });

  it('sends nothing for a press the cooldown refuses', () => {
    const { source, texts } = area();
    source.controls.keys.press('key.keyboard.k');
    source.controls.keys.release('key.keyboard.k');
    const from = source.trace.length;
    expect(source.controls.keys.press('key.keyboard.k').fired).toEqual([]);
    source.controls.keys.release('key.keyboard.k');
    expect(logged(texts(from))).toEqual([]);
  });

  it('no longer says the key and vehicle events, but says vehicle.fired', () => {
    const { only } = area();
    const said = only();
    expect(said.some((line) => line.startsWith('key.pressed'))).toBe(false);
    expect(said.some((line) => line.startsWith('vehicle.mounted'))).toBe(false);
    expect(said).toContain(
      "vehicle.fired for the script t:listen (the preview does not run vehicles' weapons)",
    );
  });
});

describe('vehicles reach scripts', () => {
  it('sends vehicle.mounted and vehicle.dismounted with the vehicle', () => {
    const { source, texts } = area();
    const id = placeKart(source);
    const from = source.trace.length;
    source.act({ type: 'useVehicle', vehicle: id });
    expect(source.vehicles.riding).toBe(id);
    source.act({ type: 'move', ...IDLE_INPUT, sneak: true });
    source.tick();
    expect(source.vehicles.riding).toBeNull();
    expect(logged(texts(from))).toEqual(['mounted kb:kart fuel 0', 'dismounted kb:kart']);
  });

  it('sends vehicle.destroyed before the rider gets out', () => {
    const { source, texts } = area();
    const id = placeKart(source);
    source.act({ type: 'useVehicle', vehicle: id });
    const from = source.trace.length;
    source.vehicles.destroy(id, false);
    expect(logged(texts(from))).toEqual(['destroyed kb:kart by nobody', 'dismounted kb:kart']);
  });
});
