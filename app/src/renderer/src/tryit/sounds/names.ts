/**
 * The vanilla event of a door's, gate's, button's, lever's or container's use sound (B1164;
 * ADR 0147 D8). The set types' and wood types' events are not a target fact (`BlockFacts` names
 * only the types), so they are found in the user's own `sounds.json` by the game's naming: the
 * material's own event (`block.iron_door.open`, `block.copper_trapdoor.close`), its `_wood` one
 * (`block.cherry_wood_door.open`), the Nether woods' shared one, then the wooden or the metal
 * one. About right; a set type whose events the game names otherwise falls back to the wooden or
 * metal sound. Without the user's `sounds.json` the first likely name stands, so the caption
 * still says what sounds; a container's is then not guessed.
 *
 * Pure: no DOM and no platform.
 */
import type { NameUseSound, UseSoundName } from '@msm/sim';

/** The set types that are not wooden (their doors sound as iron, their buttons as stone). */
const NOT_WOODEN: ReadonlySet<string> = new Set([
  'iron',
  'gold',
  'stone',
  'polished_blackstone',
  'copper',
]);
/** The woods that share the Nether's wooden sounds. */
const NETHER_WOODS: ReadonlySet<string> = new Set(['crimson', 'warped']);

const ACTION_EVENT: Readonly<Record<UseSoundName['action'], string>> = {
  open: 'open',
  close: 'close',
  press: 'click_on',
  release: 'click_off',
};

/** The likely events of a use sound, most specific first, the fallback last. */
export function useSoundCandidates(use: UseSoundName): string[] {
  const action = ACTION_EVENT[use.action];
  const m = use.material;
  const wooden = m === undefined || !NOT_WOODEN.has(m);
  const prefixes = (fallback: string): string[] => [
    ...(m === undefined ? [] : [m, `${m}_wood`]),
    ...(m !== undefined && NETHER_WOODS.has(m) ? ['nether_wood'] : []),
    fallback,
  ];
  switch (use.family) {
    case 'door':
    case 'trapdoor':
      return prefixes(wooden ? 'wooden' : 'iron').map(
        (x) => `minecraft:block.${x}_${use.family}.${action}`,
      );
    case 'button':
      return prefixes(wooden ? 'wooden' : 'stone').map(
        (x) => `minecraft:block.${x}_button.${action}`,
      );
    case 'fence_gate':
      return [
        ...prefixes('')
          .filter((x) => x !== '')
          .map((x) => `minecraft:block.${x}_fence_gate.${action}`),
        `minecraft:block.fence_gate.${action}`,
      ];
    case 'lever':
      return ['minecraft:block.lever.click'];
    case 'container': {
      // `white_shulker_box` sounds as `shulker_box`, `trapped_chest` as `chest`.
      const path = use.block.slice(use.block.indexOf(':') + 1).split('_');
      const out: string[] = [];
      for (let i = 0; i < path.length; i += 1) {
        out.push(`minecraft:block.${path.slice(i).join('_')}.${use.action}`);
      }
      return out;
    }
  }
}

/**
 * Names use sounds from the events of the user's `sounds.json` (bare names, as its keys), or
 * from the likely names alone while they are not known (`null`).
 */
export function vanillaUseSoundNamer(events: () => ReadonlySet<string> | null): NameUseSound {
  return (use) => {
    const candidates = useSoundCandidates(use);
    const known = events();
    if (known === null) return use.family === 'container' ? undefined : candidates.at(-1);
    return candidates.find((id) => known.has(id.slice('minecraft:'.length)));
  };
}
