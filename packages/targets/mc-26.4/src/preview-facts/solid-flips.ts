/**
 * The blocks whose "counts as solid" answer for hanging an item frame is flipped against the
 * bounds test of `RedstoneFacts.frames` (ADR 0138 D23 as amended; the B1184 probe's R41, plugin
 * API 1.48.0 `PreviewFacts.solidFlips`): 147 blocks, `r41.json` `solidFlipsSizes.patterns` of
 * `docs/reference/spikes/b1184/results/mc-26.4/`, in the push sweep's family encoding
 * (`expandIds` of `../redstone-sweep.ts`, repeated here as {@link expandFlips} with the three
 * sets the list uses, so this lazy chunk does not share a module with the start-up bundle),
 * decoded by `index.ts` with the rest of the preview facts, so it costs first paint nothing. `packages/targets/all/test/redstone-vibrations.test.ts`
 * decodes it and compares it with `r41.json` `solidFlips`.
 *
 * Measured again on the 26.4 release (2026-12-08, Mojang's version manifest) by plan brief B1214 on
 * 2026-12-10 (ADR 0149 D2; `docs/reference/spikes/b1214/README.md`): the B1186 frame cases recorded
 * on the release the snapshot's traces; the list is kept.
 */
export const SOLID_FLIPS =
  'amethyst_cluster azalea bamboo_sapling big_dripleaf chorus_flower cobweb conduit dead_brain_coral dead_brain_coral_fan dead_brain_coral_wall_fan dead_bubble_coral dead_bubble_coral_fan dead_bubble_coral_wall_fan dead_fire_coral dead_fire_coral_fan dead_fire_coral_wall_fan dead_horn_coral dead_horn_coral_fan dead_horn_coral_wall_fan dead_tube_coral dead_tube_coral_fan dead_tube_coral_wall_fan dried_ghast end_rod flowering_azalea icicle ladder lantern moving_piston pointed_dripstone polished_blackstone_pressure_plate scaffolding sculk_vein soul_lantern stone_pressure_plate sulfur_spike turtle_egg {C}_banner {C}_wall_banner {K}copper_lantern {W}_hanging_sign {W}_pressure_plate {W}_sign {W}_wall_hanging_sign {W}_wall_sign {heavy,light}_weighted_pressure_plate {large,medium,small}_amethyst_bud';

// The push sweep's sets this list uses (`../redstone-sweep.ts` `SETS`): wood types, dye colours,
// copper ages with their waxed forms (a leading space is an empty word).
const TREES = 'acacia birch cherry dark_oak jungle oak pale_oak poplar spruce';
const SETS: Readonly<Record<string, string>> = {
  W: `${TREES} bamboo crimson mangrove warped`,
  C: 'black blue brown cyan gray green light_blue light_gray lime magenta orange pink purple red white yellow',
  K: ' exposed_ oxidized_ weathered_ waxed_ waxed_exposed_ waxed_oxidized_ waxed_weathered_',
};

/** The ids a pattern list stands for, sorted (`expandIds` of `../redstone-sweep.ts`). */
export function expandFlips(text: string): string[] {
  const out: string[] = [];
  for (const pattern of text.split(/\s+/)) {
    if (pattern === '') continue;
    let ids = [''];
    pattern.split(/[{}]/).forEach((part, i) => {
      const words =
        i % 2 === 1 ? part.split(',').flatMap((word) => SETS[word]?.split(' ') ?? [word]) : [part];
      ids = ids.flatMap((id) => words.map((word) => id + word));
    });
    out.push(...ids);
  }
  return out.sort();
}
