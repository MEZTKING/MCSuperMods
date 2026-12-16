/**
 * The showcase list (ADR 0118 D3, D12): the cards of **See what you can make**, in order, each a
 * clip drawn from a library example by id, with Home's own Make this actions. The list belongs
 * to the app, as Home's tiles do (`components/home/tiles.ts`); the examples stay in the library
 * unchanged (B566 card 1, B567 cards 2 to 10, B588 the world cards 11 to 13, B1040 card 14:
 * a design of the World designer, ADR 0139 D21).
 *
 * These are the cards' index lines, in the first paint: words, example and **Make this**. Their
 * scripts are `scripts/showcase-scripts.ts`, loaded with the clip view and the land still
 * (B1031).
 *
 * @packageDocumentation
 */

import type { ExampleProject, TargetFacts } from '@msm/plugin-api';
import { TRADER_FLOW_ID, VEHICLE_FLOW_IDS } from '../components/home/tiles';
import type { ShowcaseClip } from './clip';

/** The showcase list: clips in the order the cards show. */
export type ShowcaseList = readonly ShowcaseClip[];

/**
 * The showcase cards, in order: blocks, creatures and plants before machines and logic (the
 * first ten, ADR 0118 D12), then the world cards (B588), which wrap onto the gallery's next row.
 */
export const SHOWCASES: ShowcaseList = Object.freeze([
  {
    id: 'wood-set',
    title: 'A set of wood',
    sentence: 'Logs, planks, stairs, a door and a tree of your own.',
    exampleId: 'example_msm_wood_set',
    make: { type: 'flows', flowIds: ['wood-set'] },
  },
  {
    id: 'pet',
    title: 'A pet',
    sentence: 'An animal you tame, that follows you and has babies.',
    exampleId: 'example_msm_tameable_pet',
    make: { type: 'flows', flowIds: ['pet'] },
  },
  {
    id: 'crop',
    title: 'Plants that grow',
    sentence: 'A crop you plant, grow and eat.',
    exampleId: 'example_msm_crop',
    make: { type: 'flows', flowIds: ['crop'] },
    // Its wild patch spreads with the int provider `trapezoid`, which an older version has not
    // got and refuses in words (B1377), so the example does not lower whole there.
    wholeOn: (target) => target.support !== 'older',
  },
  {
    id: 'machine',
    title: 'A machine',
    sentence: 'A block that works on items, fed by hoppers.',
    exampleId: 'example_msm_ore_crusher',
    make: { type: 'flows', flowIds: ['machine'] },
  },
  {
    id: 'vehicle',
    title: 'A vehicle',
    sentence: 'Something to drive, with seats and a cannon.',
    exampleId: 'example_msm_vehicle',
    make: { type: 'flows', flowIds: VEHICLE_FLOW_IDS },
  },
  {
    id: 'portal',
    title: 'A portal',
    sentence: 'A doorway to a new world of your own.',
    exampleId: 'example_msm_sky_portal',
    make: { type: 'flows', flowIds: ['portal'] },
  },
  {
    id: 'sparkles',
    title: 'Sparkles',
    sentence: 'Particles of your own, on blocks and wands.',
    exampleId: 'example_msm_firefly_jar',
    make: { type: 'flows', flowIds: ['particle'] },
  },
  {
    id: 'trader',
    title: 'A trader',
    sentence: 'Someone who sells you things for emeralds.',
    exampleId: 'example_msm_roadside_merchant',
    make: { type: 'flows', flowIds: [TRADER_FLOW_ID] },
  },
  {
    id: 'fluid',
    title: 'A liquid of your own',
    sentence: 'A liquid with its own bucket, lakes and feel.',
    exampleId: 'example_msm_fluid',
    make: { type: 'flows', flowIds: ['fluid'] },
  },
  {
    id: 'rules',
    title: 'Rules: a lucky block',
    sentence: 'Make things happen without code: break it and see.',
    exampleId: 'example_msm_rules',
    make: { type: 'example' },
  },
  {
    id: 'world-islands',
    title: 'A world of islands',
    sentence: 'Your own world: small sandy islands in a wide sea.',
    exampleId: 'example_world_coral_isles',
    make: { type: 'flows', flowIds: ['world-islands'] },
    world: true,
  },
  {
    id: 'world-mountains',
    title: 'A world of tall mountains',
    sentence: 'Your own world: snowy peaks as tall as the sky allows.',
    exampleId: 'example_world_frost_peaks',
    make: { type: 'flows', flowIds: ['world-mountains'] },
    world: true,
  },
  {
    id: 'world-caves',
    title: 'A world of caves',
    sentence: 'Your own world: caves under a roof of rock, with lava lakes.',
    exampleId: 'example_world_ember_caverns',
    make: { type: 'flows', flowIds: ['world-caves'] },
    world: true,
  },
  {
    id: 'world-designer',
    title: 'Design your own world',
    sentence: 'Your own world, drawn live as you move its sliders.',
    exampleId: 'example_world_four_climes',
    make: { type: 'flows', flowIds: ['world_designer'] },
    world: true,
  },
]);

/**
 * The cards whose example is offered on `target`: among `examples` (the session library's) and
 * supported there. A card whose example is missing or unsupported is hidden (ADR 0118 D3, U11),
 * and so is one whose example does not lower whole there (`wholeOn`, B1377c).
 */
export function showcasesFor(
  target: TargetFacts,
  examples: readonly ExampleProject[],
  list: ShowcaseList = SHOWCASES,
): ShowcaseClip[] {
  const byId = new Map(examples.map((example) => [example.id, example]));
  return list.filter((clip) => {
    const example = byId.get(clip.exampleId);
    return (
      example !== undefined &&
      (example.supports?.(target) ?? true) &&
      (clip.wholeOn?.(target) ?? true)
    );
  });
}

/**
 * The name **Make this** offers for a new mod when none is open (ADR 0118 D10: "Elm Mod"), from
 * the card's example; a card not listed here gets "My Mod".
 */
const MOD_NAMES: Readonly<Record<string, string>> = {
  'wood-set': 'Elm Mod',
  pet: 'Fox Mod',
  crop: 'Onion Mod',
  machine: 'Crusher Mod',
  vehicle: 'Tank Mod',
  portal: 'Sky Mod',
  sparkles: 'Firefly Mod',
  trader: 'Merchant Mod',
  fluid: 'Oil Mod',
  rules: 'Lucky Mod',
  'world-islands': 'Island Mod',
  'world-mountains': 'Mountain Mod',
  'world-caves': 'Cave Mod',
  'world-designer': 'Climes Mod',
};

/** The mod name a card's **Make this** prefills when no mod is open (B569). */
export function showcaseModName(clip: ShowcaseClip): string {
  return MOD_NAMES[clip.id] ?? 'My Mod';
}
