/**
 * Held and worn items (B1166, ADR 0147 D6 and A11): `msm:while_held` in either hand only and
 * `msm:while_worn` in the item's own armour slot only, on the ticks where `(tick + the player's
 * id) mod interval_ticks == 0`, as B1156's TQ10 measured on both targets with the sample mod's
 * `ruby_purse` (either hand, every 10 ticks) and `ruby_crown` (helmet, every 10 ticks): five
 * firings in 45 ticks, never in another slot. Also the hands' swap, **Wear** and the use key, and
 * the trigger engine leaving no world listener behind.
 */
import type { Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  type EventContext,
  type EventDefinitions,
  HeldItems,
  type HeldTriggers,
  heldDue,
  LocalWorldSource,
  readEventDefinitions,
  SIM_PLAYER_ID,
  type SimFiles,
  type SimLog,
  SimTrace,
  TriggerEngine,
  type WornSlot,
  wornSlotOf,
} from '../../src/index.js';
import { builtInTargets, lowerFixture } from '../lower-fixture.js';

const PURSE = 'msm_sample_mod:ruby_purse';
const CROWN = 'msm_sample_mod:ruby_crown';
const RUBY = 'msm_sample_mod:ruby';
/** The spike's window (`held.json`): 45 ticks a case. */
const WINDOW = 45;

let targets: readonly Target[] = [];
const lowered = new Map<string, SimFiles>();

beforeAll(async () => {
  targets = await builtInTargets();
  for (const target of targets) {
    lowered.set(target.mcVersion, (await lowerFixture('sample-mod', target)).files);
  }
}, 120_000);

const filesOf = (target: Target): SimFiles => lowered.get(target.mcVersion) as SimFiles;

const quietLog = (): SimLog & { lines: string[]; only: string[] } => {
  const lines: string[] = [];
  const only: string[] = [];
  return {
    lines,
    only,
    info: (text) => lines.push(text),
    onlyInMinecraft: (what) => only.push(what),
  };
};

/** A held items engine over the definitions, recording each firing's tick and spec. */
function recorder(events: EventDefinitions) {
  const fired: { tick: number; item: string; spec: string; sentence: string }[] = [];
  let now = 0;
  const triggers: HeldTriggers = {
    events,
    fireTrigger(_kind, id, specId, _ctx: EventContext, sentence) {
      fired.push({ tick: now, item: id, spec: specId, sentence });
      return true;
    },
  };
  const held = new HeldItems();
  const log = quietLog();
  held.connect({ triggers, feet: () => ({ x: 0.5, y: 0, z: 0.5 }), log });
  const run = (
    from: number,
    ticks: number,
    input: {
      main?: string | undefined;
      off?: string;
      worn?: Partial<Record<WornSlot, string>>;
    },
  ): number[] => {
    const at = fired.length;
    for (let t = from; t < from + ticks; t += 1) {
      now = t;
      held.tick({
        now: t,
        main: input.main,
        ...(input.off === undefined ? {} : { off: input.off }),
        ...(input.worn === undefined ? {} : { worn: input.worn }),
      });
    }
    return fired.slice(at).map((one) => one.tick);
  };
  return { held, fired, run, log };
}

/** The game's phase rule (A11): every firing on a tick where `(tick + id) mod 10 == 0`. */
const inPhase = (ticks: readonly number[], interval = 10): boolean =>
  ticks.every((tick) => (tick + SIM_PLAYER_ID) % interval === 0);

describe('held and worn items as the game fires them (TQ10)', () => {
  it('reads the sample mod on both targets', () => {
    expect(targets.length).toBeGreaterThanOrEqual(2);
    for (const target of targets) {
      const events = readEventDefinitions(filesOf(target), target);
      expect(events.get('item', PURSE)?.triggers.get('item:msm:while_held')).toMatchObject({
        hand: 'either',
        intervalTicks: 10,
      });
      expect(events.get('item', CROWN)?.armourSlot).toBe('helmet');
      expect(wornSlotOf(events, CROWN)).toBe('head');
    }
  });

  it('fires the purse five times in 45 ticks in either hand, never elsewhere, on the phase', () => {
    for (const target of targets) {
      const events = readEventDefinitions(filesOf(target), target);
      // A fresh area's first 45 ticks: every 10 ticks from the third, as the spike's cases on
      // the default target (the newer one's fired from the second: the server's clock differs,
      // not the rule).
      const main = recorder(events).run(1, WINDOW, { main: PURSE });
      expect(main, `${target.mcVersion} main hand`).toEqual([3, 13, 23, 33, 43]);
      expect(inPhase(main)).toBe(true);
      const off = recorder(events).run(1, WINDOW, { main: undefined, off: PURSE });
      expect(off, `${target.mcVersion} off hand`).toEqual([3, 13, 23, 33, 43]);
      // Any window: the count is 4 or 5 and every firing is on the phase.
      for (const start of [1807, 1856, 2003]) {
        const later = recorder(events).run(start, WINDOW, { main: PURSE });
        expect(later.length).toBeGreaterThanOrEqual(4);
        expect(later.length).toBeLessThanOrEqual(5);
        expect(inPhase(later)).toBe(true);
        expect((later[0] ?? 99) - start).toBeLessThan(10);
      }
      // Another hotbar slot is neither hand: nothing in the hands, nothing fires.
      expect(recorder(events).run(0, WINDOW, { main: RUBY })).toEqual([]);
      // Worn on the head (not armour): nothing.
      expect(recorder(events).run(0, WINDOW, { main: undefined, worn: { head: PURSE } })).toEqual(
        [],
      );
    }
  });

  it('fires the crown five times on the head and never in the hand or another slot', () => {
    for (const target of targets) {
      const events = readEventDefinitions(filesOf(target), target);
      const head = recorder(events).run(1, WINDOW, { main: undefined, worn: { head: CROWN } });
      expect(head, target.mcVersion).toEqual([3, 13, 23, 33, 43]);
      expect(inPhase(head)).toBe(true);
      expect(recorder(events).run(0, WINDOW, { main: CROWN })).toEqual([]);
      expect(recorder(events).run(0, WINDOW, { main: undefined, off: CROWN })).toEqual([]);
      expect(recorder(events).run(0, WINDOW, { main: undefined, worn: { chest: CROWN } })).toEqual(
        [],
      );
      // Purse and crown together: both fire (the spike's "both" case).
      const both = recorder(events);
      both.run(1, WINDOW, { main: PURSE, worn: { head: CROWN } });
      expect(both.fired.filter((one) => one.item === PURSE)).toHaveLength(5);
      expect(both.fired.filter((one) => one.item === CROWN)).toHaveLength(5);
    }
  });

  it('keeps the hand a while_held names', () => {
    const target = targets[0] as Target;
    const files = new Map(filesOf(target));
    const purse = JSON.parse(String(files.get('msm/msm_sample_mod/item/ruby_purse.json')));
    purse.components['msm:while_held'].hand = 'off';
    files.set('msm/msm_sample_mod/item/ruby_purse.json', JSON.stringify(purse));
    const events = readEventDefinitions(files, target);
    expect(recorder(events).run(0, 20, { main: PURSE })).toEqual([]);
    expect(recorder(events).run(1, 20, { main: undefined, off: PURSE })).toEqual([3, 13]);
    expect(heldDue(3, 10)).toBe(true);
    expect(heldDue(-17, 10)).toBe(true);
  });

  it('says once that while_worn never fires without msm:armor', () => {
    const target = targets[0] as Target;
    const files = new Map(filesOf(target));
    const crown = JSON.parse(String(files.get('msm/msm_sample_mod/item/ruby_crown.json')));
    delete crown.components['msm:armor'];
    files.set('msm/msm_sample_mod/item/ruby_crown.json', JSON.stringify(crown));
    const one = recorder(readEventDefinitions(files, target));
    expect(one.run(0, WINDOW, { main: undefined, worn: { head: CROWN } })).toEqual([]);
    expect(one.log.only).toHaveLength(1);
    expect(one.log.only[0]).toContain('never fires');
  });
});

describe('the hands and the armour slots', () => {
  it('swaps the hands with F and ends the swap when another slot is chosen', () => {
    const events = readEventDefinitions(filesOf(targets[0] as Target), targets[0] as Target);
    const { held, run, log } = recorder(events);
    held.select(PURSE);
    expect(held.main).toBe(PURSE);
    held.swapHands();
    expect(held.off).toBe(PURSE);
    expect(held.main).toBeUndefined();
    expect(log.lines.at(-1)).toBe(
      'You swapped hands: Ruby Purse in the off hand, nothing in the main hand.',
    );
    // The purse now fires from the off hand only (five, not ten).
    expect(run(1, WINDOW, { main: PURSE })).toHaveLength(5);
    held.select(RUBY);
    expect(held.main).toBe(RUBY);
    expect(held.off).toBe(PURSE);
  });

  it('wears an armour item only in its own slot, takes it off, and refuses others', () => {
    const events = readEventDefinitions(filesOf(targets[0] as Target), targets[0] as Target);
    const { held, run, log } = recorder(events);
    expect(held.wear(PURSE)).toBeUndefined();
    expect(log.lines.at(-1)).toBe('Ruby Purse is not armour, so it cannot be worn.');
    expect(held.wear(CROWN)).toBe('head');
    expect(held.worn()).toEqual({ head: CROWN });
    expect(log.only).toEqual(["armour's protection: the preview player takes no damage"]);
    expect(run(1, WINDOW, {})).toHaveLength(5);
    held.takeOff('head');
    expect(held.worn()).toEqual({});
    expect(run(100, WINDOW, {})).toEqual([]);
    expect(wornSlotOf(events, 'minecraft:iron_boots')).toBe('feet');
    expect(wornSlotOf(events, 'minecraft:elytra')).toBe('chest');
    expect(wornSlotOf(events, 'minecraft:stick')).toBeUndefined();
  });
});

describe('held items in the area', () => {
  /** The area's own trigger engine (what the source connects the held items to). */
  const triggersOf = (source: LocalWorldSource): TriggerEngine =>
    (source as unknown as { triggers: TriggerEngine }).triggers;

  const area = (target: Target): LocalWorldSource => {
    const source = new LocalWorldSource({ files: filesOf(target), target, seed: 1 });
    source.held.connect({
      triggers: triggersOf(source),
      feet: () => source.player.position,
      log: source.log,
    });
    return source;
  };

  it('gives a ruby every half second the purse is held, and wears the crown by the use key', () => {
    for (const target of targets) {
      const source = area(target);
      source.held.select(PURSE);
      for (let i = 0; i < WINDOW; i += 1) source.tick();
      expect(source.inventory.count(RUBY), target.mcVersion).toBe(5);
      const lines = source.trace.filter((entry) => entry.kind === 'trigger');
      expect(lines.at(-1)?.text).toBe(
        'You held Ruby Purse in your main hand (every 0.5 seconds), so its event "msm_sample_mod:purse" ran.',
      );
      // The use key in the air on armour puts it on.
      expect(source.useItem(CROWN)).toBe(true);
      expect(source.held.worn()).toEqual({ head: CROWN });
    }
  });

  it('leaves no world listener after setFiles twice, and none of a disposed engine', () => {
    const target = targets[0] as Target;
    const source = area(target);
    const listeners = (): number =>
      (source.world as unknown as { listeners: Set<unknown> }).listeners.size;
    const before = listeners();
    source.setFiles(filesOf(target), target);
    source.setFiles(filesOf(target), target);
    expect(listeners()).toBe(before);
    const engine = new TriggerEngine(readEventDefinitions(filesOf(target), target), {
      world: source.world,
      catalogue: () => {
        throw new Error('not used');
      },
      player: source.player,
      entities: source.entities,
      trace: new SimTrace(source.log, () => 0),
      now: () => 0,
      effect: () => {},
    });
    expect(listeners()).toBe(before + 1);
    engine.dispose();
    engine.dispose();
    expect(listeners()).toBe(before);
  });
});
