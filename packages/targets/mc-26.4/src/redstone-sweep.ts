/**
 * The B1076 spike's registry sweep (R30) and attached parts (R31) of this target, in a compact
 * encoding decoded when the facts are built (ADR 0138 D9, D16 and D18; plugin API 1.42.0, plan
 * brief B1083): `docs/reference/spikes/b1076/results/mc-26.4/push-sweep.json` and
 * `push-sweep-project.json`, and the README's R31 table. `packages/targets/all/test/redstone.test.ts`
 * decodes it and compares it with those files, and each id with the vendored block list.
 *
 * The encoding: a list of id patterns separated by white space; a pattern is literal text and
 * groups in braces, each group one of its comma-separated alternatives (an empty one allowed), and
 * an alternative that is a key of {@link SETS} stands for each of its words; a pattern gives every
 * combination. `pops` is two bits a block over `breaks` then `stays` (bit 1 pull, bit 2 slime
 * pull), three blocks a character of {@link DIGITS}, trailing zeros left out. `project` and
 * `attached` are described where they are decoded.
 *
 * Measured again on the 26.4 release (2026-12-08, Mojang's version manifest) by plan brief B1214 on
 * 2026-12-10 (ADR 0149 D2; `docs/reference/spikes/b1214/README.md`): `pistonSweepParity` on the
 * release pushed, pulled and slime-pulled 1,361 blocks (1,307 of the registry, 54 project blocks;
 * 4,083 tries) and found every outcome as encoded here, so the encoding is kept as the B1076 spike
 * wrote it.
 *
 * @packageDocumentation
 */

import type {
  RedstoneAttachedCarrier,
  RedstoneAttachedFacts,
  RedstoneAttachedKind,
  RedstoneAttachedKindFacts,
  RedstoneAttachedOutcome,
  RedstoneAttachedPlace,
  RedstoneProjectPushFacts,
  RedstonePushSweepFacts,
} from '@msm/plugin-api';

/**
 * The words of the patterns' named sets, space-separated (a leading space is an empty word): `T` the
 * trees with saplings, `W` the wood types, `C` the dye colours, `K` the copper ages with their
 * waxed forms, `F` the flowers with potted forms.
 */
const SETS: Record<string, string> = {
  T: 'acacia birch cherry dark_oak jungle oak pale_oak poplar spruce',
  C: 'black blue brown cyan gray green light_blue light_gray lime magenta orange pink purple red white yellow',
  K: ' exposed_ oxidized_ weathered_ waxed_ waxed_exposed_ waxed_oxidized_ waxed_weathered_',
  F: 'allium azure_bluet blue_orchid closed_eyeblossom cornflower dandelion golden_dandelion lily_of_the_valley open_eyeblossom orange_tulip oxeye_daisy pink_tulip poppy red_tulip torchflower white_tulip wither_rose',
};
SETS.W = `${SETS.T} bamboo crimson mangrove warped`;

/** The characters of `pops`, each six bits. */
const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** The ids a pattern list stands for, sorted (see the file's comment). */
export function expandIds(text: string): string[] {
  const out: string[] = [];
  for (const pattern of text.split(/\s+/)) {
    if (pattern === '') continue;
    let ids = [''];
    // Even parts are literal text, odd parts the groups in braces.
    pattern.split(/[{}]/).forEach((part, i) => {
      const words =
        i % 2 === 1 ? part.split(',').flatMap((word) => SETS[word]?.split(' ') ?? [word]) : [part];
      ids = ids.flatMap((id) => words.map((word) => id + word));
    });
    out.push(...ids);
  }
  return out.sort();
}

/**
 * The outcome letters of the sweep and the attached parts: `m` moves, `b` breaks, `s` stays, `p`
 * pops, `d` drops, `x` stops the push.
 */
const OUTCOME: Readonly<Record<string, string>> = {
  m: 'moves',
  b: 'breaks',
  s: 'stays',
  p: 'pops',
  d: 'drops',
  x: 'stops_push',
};

/** The carriers in the order of an attached code's letters. */
const CARRIERS: readonly RedstoneAttachedCarrier[] = ['block', 'slime_block', 'honey_block'];

/**
 * `project`: groups separated by `;`, each three outcome letters (push, pull, slime pull), `:`
 * and the type names it holds.
 */
function decodeProject(text: string): Record<string, RedstoneProjectPushFacts> {
  const out: Record<string, RedstoneProjectPushFacts> = {};
  for (const group of text.split(';')) {
    const [code = '', names = ''] = group.split(':');
    for (const name of names.split(' ')) {
      const [push, pull, slimePull] = [...code].map((letter) => OUTCOME[letter]);
      out[name] = { push, pull, slimePull } as RedstoneProjectPushFacts;
    }
  }
  return out;
}

/**
 * `attached`: kinds separated by `;`, each `kind=patterns=places` (no patterns: the kind is the id), the places groups separated by
 * `/`, each the places (comma-separated), `:` and one letter a carrier (`-` where the part cannot
 * stand on it).
 */
function decodeAttached(
  text: string,
): Partial<Record<RedstoneAttachedKind, RedstoneAttachedKindFacts>> {
  const out: Partial<Record<RedstoneAttachedKind, RedstoneAttachedKindFacts>> = {};
  for (const entry of text.split(';')) {
    const [kind = '', patterns = '', groups = ''] = entry.trim().split('=');
    const places: Partial<
      Record<
        RedstoneAttachedPlace,
        Partial<Record<RedstoneAttachedCarrier, RedstoneAttachedOutcome>>
      >
    > = {};
    for (const group of groups.split('/')) {
      const [names = '', code = ''] = group.split(':');
      const outcomes: Partial<Record<RedstoneAttachedCarrier, RedstoneAttachedOutcome>> = {};
      CARRIERS.forEach((carrier, i) => {
        const outcome = OUTCOME[code[i] ?? '-'];
        if (outcome !== undefined) outcomes[carrier] = outcome as RedstoneAttachedOutcome;
      });
      for (const place of names.split(','))
        places[place as RedstoneAttachedPlace] = { ...outcomes };
    }
    out[kind as RedstoneAttachedKind] = { blocks: expandIds(patterns || kind), places };
  }
  return out;
}

/** The sweep's lists, from the encoding (see the file's comment). */
function decodeSweep(
  tried: number,
  notTried: string,
  breaksText: string,
  staysText: string,
  notPulledText: string,
  pops: string,
  project: string,
): RedstonePushSweepFacts {
  const breaks = expandIds(breaksText);
  const notPulled = expandIds(notPulledText);
  const stays = expandIds(staysText);
  const pull: string[] = [];
  const slimePull: string[] = [];
  [...breaks, ...stays].forEach((id, i) => {
    const bits = (DIGITS.indexOf(pops[Math.floor(i / 3)] ?? 'A') >> ((i % 3) * 2)) & 3;
    if (bits & 1) pull.push(id);
    if (bits & 2) slimePull.push(id);
  });
  return {
    tried,
    notTried: expandIds(notTried),
    breaks,
    stays,
    notPulled,
    // What a sticky piston does not pull is what it does not pull at all, and honey (R27).
    notSticky: [...notPulled, 'honey_block'].sort(),
    pops: { pull: pull.sort(), slimePull: slimePull.sort() },
    project: decodeProject(project),
  };
}

/** The registry sweep of this target (R30). */
export const pushSweep: RedstonePushSweepFacts = decodeSweep(
  1311,
  'air cave_air soul_fire void_air',
  'amethyst_cluster azalea bamboo bamboo_sapling beetroots bell brittle_ice bubble_column ' +
    'budding_amethyst bush cactus cake candle candle_cake carrots carved_pumpkin cobweb cocoa ' +
    'comparator fern fire flowering_azalea frogspawn glow_lichen ice_crystal icicle iron_door ' +
    'kelp ladder lantern large_fern lava leaf_litter lever lilac lily_pad mangrove_propagule ' +
    'melon moss_{block,carpet} nether_{sprouts,wart} ' +
    'pale_{hanging_moss,moss_block,moss_carpet} peony pink_petals pointed_dripstone potatoes ' +
    'potted_{azalea_bush,bamboo,brown_mushroom,cactus,crimson_fungus,crimson_roots,dead_bush,fern,flowering_azalea_bush,mangrove_propagule,red_mushroom,warped_fungus,warped_roots} ' +
    'pumpkin red_shrub redstone_wire repeater resin_clump scaffolding sculk_vein sea_pickle ' +
    'seagrass shulker_box snow spore_blossom straw_bed structure_void sugar_cane sulfur_spike ' +
    'sunflower suspicious_{gravel,sand} tall_seagrass tripwire tripwire_hook vine water ' +
    'wheat wildflowers ' +
    '{acacia,azalea,birch,cherry,dark_oak,flowering_azalea,jungle,mangrove,oak,orange_poplar,pale_oak,red_poplar,spruce,yellow_poplar}_leaves ' +
    '{attached_melon,attached_pumpkin,big_dripleaf,melon,pumpkin}_stem {big,small}_dripleaf ' +
    '{brain,bubble,fire,horn,tube}_coral{,_fan,_wall_fan} ' +
    '{brown,red,shelf}_mushroom {cactus,chorus}_flower {cave,twisting,weeping}_vines ' +
    '{cave_vines,chorus,kelp,pitcher,twisting_vines,weeping_vines}_plant ' +
    '{copper_,redstone_,soul_,}{,wall_}torch ' +
    '{creeper,dragon,piglin,player,zombie}{,_wall}_head ' +
    '{crimson,hanging,warped}_roots {crimson,warped}_fungus ' +
    '{dead,firefly,rose,sweet_berry}_bush {decorated,flower}_pot {dragon,turtle}_egg ' +
    '{jack_o,soul}_lantern {large,medium,small}_amethyst_bud {pitcher,torchflower}_crop ' +
    '{short,short_dry,tall,tall_dry}_grass ' +
    '{,wither_}skeleton{,_wall}_skull ' +
    '{C}{_bed,_candle,_candle_cake,_shulker_box} {potted_,}{F} ' +
    '{K}{copper_door,copper_golem_statue,copper_lantern} {potted_,}{T}_sapling ' +
    '{W,polished_blackstone,stone}_{button,pressure_plate} ' +
    '{heavy,light}_weighted_pressure_plate {W}_door',
  'anvil barrel barrier beacon bedrock bee_nest beehive blast_furnace brewing_stand ' +
    'calibrated_sculk_sensor campfire chest chiseled_bookshelf conduit crafter creaking_heart ' +
    'crying_obsidian daylight_detector dispenser dropper enchanting_table ' +
    'end_{gateway,portal,portal_frame} furnace grindstone hopper jigsaw jukebox lectern light ' +
    'lodestone moving_piston nether_portal obsidian piston_head potent_sulfur ' +
    'reinforced_deepslate respawn_anchor sculk_{catalyst,sensor,shrieker} smoker ' +
    'soul_campfire spawner trial_spawner vault ' +
    '{chain_command,command,repeating_command,structure,test,test_instance}_block ' +
    '{chipped,damaged}_anvil {ender,trapped}_chest {C}_{,wall_}banner {K}copper_chest ' +
    '{W}_{,wall_}{,hanging_}sign {W}_shelf',
  '{C}_glazed_terracotta',
  'Co8iK4ACIAACMAww4AMgA-CAgCiIAKgCAgALyLAAAwAIggggAAA6AAgACDuAKAoADCoAg4CIC6AAAAAAAAAAAAAMAAgICLDqAMgIgCMCqgjwArICAAAAAMAqAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAC',
  'bpp:column_plant crop multiface stem stem_attached vine;bsp:berry_bush button ladder ' +
    'sapling tall_plant torch_wall;bss:bed cake candle cocoa door dripleaf dripleaf_stem ' +
    'flower_pot flower_pot_poppy growing_plant growing_plant_plant lantern layers leaves ' +
    'potted_plant pressure_plate scaffolding sea_pickle torch;mmm:block carpet chain ' +
    'directional fence fence_gate horizontal pane pillar rod slab stairs trapdoor ' +
    'wall;sps:portal;sss:container hanging_sign hanging_sign_wall machine sign sign_wall',
);

/** What attached parts do on a moved block, slime block and honey block (R31). */
export const attachedOutcomes: NonNullable<RedstoneAttachedFacts['outcomes']> = decodeAttached(
  'lever==top,side,bottom:ddd/front:bbb; ' +
    'button={W,polished_blackstone,stone}_button=top,side,bottom:ddd/front:bbb; ' +
    'redstone_torch=redstone_{,wall_}torch=top,side:ddd/front:bbb; ' +
    'dust=redstone_wire=top:ddd;repeater==top:ddd;comparator==top:ddd; ' +
    'plate={W,heavy_weighted,light_weighted,polished_blackstone,stone}_pressure_plate=top:ddd ' +
    ';door={W,iron}_door {K}copper_door=top:ddd; ' +
    'rail={,activator_,detector_,powered_}rail=top:dmd;carpet={C}_carpet=top:smm; ' +
    'ladder==side:ddd/front:bbb;tripwire_hook==side:ddd/front:bbb; ' +
    'sign={W}{_sign,_wall_sign}=top,side:sss/front:xxx; ' +
    'hanging_sign={W}_hanging_sign=hanging_below:ddd;lantern={,soul_}lantern ' +
    '{K}copper_lantern=top:ddd/hanging_below:ddd',
);
