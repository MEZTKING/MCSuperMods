/**
 * The B1184 probe's game events and vibration facts of this target (ADR 0138 D23 as amended;
 * plugin API 1.48.0, plan brief B1185): `docs/reference/spikes/b1184/results/mc-26.4/`
 * (`registry.json` for R46, `cases-events-changes.json` for R47, the sensor cases for R53 and
 * R55, the player's and mobs' cases for R48 and R49), in a compact encoding decoded when the
 * facts are built, as `redstone-sweep.ts` does for the push sweep.
 * `packages/targets/all/test/redstone-vibrations.test.ts` decodes it and compares it with those
 * files entry for entry.
 *
 * The event table: patterns of the push sweep's encoding ({@link expandIds}), each id an event's
 * name followed by its frequency as a letter (`A` 0 to `P` 15), then `!` when a sensor does not
 * hear it (not in the tag `vibrations`), `~` when sneaking silences it (the tag
 * `ignore_vibrations_sneaking`) and the radius when it is not 16. The tags are patterns of the
 * same encoding. The facts sit in the start-up bundle (ADR 0138 D25 as amended), so the table is
 * written as short as it reads.
 *
 * Measured again on the 26.4 release (2026-12-08, Mojang's version manifest) by plan brief B1214 on
 * 2026-12-10 (ADR 0149 D2; `docs/reference/spikes/b1214/README.md`): the nine B1186 cases of
 * `fixtures/redstone-parity` (frames by hand, vibrations, the calibrated table, resonance) recorded
 * on the release the snapshot's traces, so no case or decoded fact sent anything back to the B1184
 * probe and every value is kept.
 *
 * @packageDocumentation
 */

import type {
  RedstoneCauseEventPair,
  RedstoneVibrationEventFacts,
  RedstoneVibrationFacts,
} from '@msm/plugin-api';
import { expandIds } from './redstone-sweep';

/** The game events of R46 (see the file's comment). */
const EVENTS =
  'block_{activateK,attachK,changeL,closeJ,deactivateJ,destroyM,detachJ,openK,placeN} bounceC drinkI eatI equipF explodeP flapB shearG shriekA!@32 splashC stepB~ swimB~ teleportO unequipE container_{closeJ,openK} elytra_glideE entity_{actionE,damageH,dieP,dismountF,interactG,mountG,placeO} fluid_{pickupM,placeN} hit_groundC~ instrument_playD item_interact_{finishD~,startA!~} jukebox_{playA!@10,stop_playA!@10} lightning_strikeO note_block_playK prime_fuseK projectile_{landC,shootD~} sculk_sensor_tendrils_clickingA! resonate_{1B,2C,3D,4E,5F,6G,7H,8I,9J,10K,11L,12M,13N,14O,15P}';

/** The blocks and items of the tag `dampens_vibrations` (R46: the same 64 in both). */
const DAMPENERS = expandIds('{C}_{carpet,wool,wool_slab,wool_stairs}');

/** A lever, a piston (R47). */
const ACTIVATE: RedstoneCauseEventPair = { on: 'block_activate', off: 'block_deactivate' };

/** A door, a trapdoor (R47). */
const OPEN: RedstoneCauseEventPair = { on: 'block_open', off: 'block_close' };

/** The event table's entries, sorted by name (see the file's comment). */
export function decodeVibrationEvents(text: string): RedstoneVibrationEventFacts[] {
  return expandIds(text)
    .map((id) => {
      const m = /([A-P])(\W*)(\d*)$/.exec(id) as RegExpExecArray;
      const marks = m[2] as string;
      return {
        name: id.slice(0, m.index),
        frequency: (m[1] as string).charCodeAt(0) - 65,
        radius: Number(m[3]) || 16,
        heard: !marks.includes('!'),
        silencedBySneaking: marks.includes('~'),
      };
    })
    .sort((a, b) => (a.name < b.name ? -1 : 1));
}

/** The members of `vibrations` plugin API 1.48.0 adds (R46 to R49, R53, R55). */
export const vibrationEventFacts: Pick<
  RedstoneVibrationFacts,
  | 'events'
  | 'causeEvents'
  | 'occluders'
  | 'dampeners'
  | 'comparatorReads'
  | 'resonance'
  | 'stepCadence'
> = {
  events: decodeVibrationEvents(EVENTS),
  // R47; `player` is left out: a player's change sends the event of what it is.
  causeEvents: {
    block_destroy: 'block_destroy',
    block_place_by_player: 'block_place',
    lever: ACTIVATE,
    piston: ACTIVATE,
    note_block: 'note_block_play',
    door: OPEN,
    trapdoor: OPEN,
    set_without_event: null,
    dust: null,
    lamp: null,
    repeater: null,
    // An empty dispenser fired (a dispenser firing an item was not measured).
    dispenser: 'block_activate',
    command: null,
  },
  occluders: expandIds('{C}_wool'),
  dampeners: { blocks: DAMPENERS, items: DAMPENERS },
  comparatorReads: { from: 2, until: 2 },
  resonance: { resonators: ['amethyst_block'], eventPrefix: 'resonate_' },
  stepCadence: { walk: 1.67, sprint: 1.67, swim: 1.65, mob: 1.65 },
};
