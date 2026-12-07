/**
 * The Custom mob starter (ADR 0028, ADR 0029; wizard parameters ADR 0040 D2): an animated mob
 * (by default the Ruby Golem) that wanders the chosen biomes, fights back when hit (or never
 * fights, or hunts players), drops emeralds and bursts into sparks when it dies. It brings its
 * geo model, animation set, placeholder skin and spawn egg texture, a loot table, a function
 * and the `msm:mod` metadata. ADR 0073 D2 adds a fourth behaviour, the hostile archer that
 * shoots arrows (`msm:ranged_attack`), `base` `monster` for the hostile ones, `renderer` `auto`
 * (GeckoLib where the target has it, the runtime's own renderer elsewhere, ADR 0072 D6) and
 * extra variants. Since ADR 0142 D6 (B1012) the archer holds a bow at its arm bones. New entities need the Fabric mod jar export (with `msm_runtime`, and GeckoLib
 * where the target has it); the vanilla pack exports carry only the models, textures, language
 * keys, loot table and function.
 */
import type { BundleContext, ContentBundle, JsonObject, StarterParameter } from '@msm/plugin-api';
import type { Rgb } from '../assets/png';
import {
  COLOURS,
  element,
  KINDS,
  modIdFromNamespace,
  packElement,
  rl,
  skinTexture,
  texture,
} from '../content/bundle';
import { bipedAnimations, bipedGeometry } from '../content/entities';
import {
  LAND_VARIANT_PLACES,
  readVariants,
  variantNotes,
  variantParameters,
  variantsComponent,
} from '../content/mob-flows';
import { bipedPresetAnimations } from '../content/mob-presets';
import {
  decodePngDataUrl,
  hexFromRgb,
  imageValue,
  NAME_MAX_LENGTH,
  NAME_PATTERN,
  nameForms,
  numberValue,
  readValues,
  rgbFromHex,
  stringValue,
} from '../content/parameters';

/** The spawn egg's default spot colour: the ruby red at 71 per cent, as earlier versions drew it. */
const EGG_SPOTS: Rgb = [139, 20, 37];

/** The largest skin file the wizard accepts. */
const SKIN_MAX_BYTES = 256 * 1024;

/** The biome tags the wizard offers, with the words the notes use. */
const BIOMES: readonly { tag: string; label: string; every: string; plural: string }[] = [
  { tag: '#minecraft:is_forest', label: 'Forests', every: 'every forest', plural: 'forests' },
  { tag: '#minecraft:is_taiga', label: 'Taigas', every: 'every taiga', plural: 'taigas' },
  { tag: '#minecraft:is_jungle', label: 'Jungles', every: 'every jungle', plural: 'jungles' },
  { tag: '#minecraft:is_savanna', label: 'Savannas', every: 'every savanna', plural: 'savannas' },
  {
    tag: '#minecraft:is_mountain',
    label: 'Mountains',
    every: 'every mountain biome',
    plural: 'mountains',
  },
  { tag: '#minecraft:is_badlands', label: 'Badlands', every: 'all badlands', plural: 'badlands' },
  { tag: '#minecraft:is_beach', label: 'Beaches', every: 'every beach', plural: 'beaches' },
];

/** The Custom mob wizard's questions (ADR 0040 D2), steps "Mob", "Behaviour" and "Spawning". */
export const CUSTOM_MOB_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  {
    id: 'mob_name',
    label: 'Mob name',
    description: 'The English name. Ids derive from it: Ruby Golem gives ruby_golem.',
    group: 'Mob',
    type: 'string',
    default: 'Ruby Golem',
    pattern: NAME_PATTERN,
    maxLength: NAME_MAX_LENGTH,
  },
  {
    id: 'colour',
    label: 'Skin colour',
    description: 'The colour of the drawn skin.',
    group: 'Mob',
    type: 'colour',
    default: hexFromRgb(COLOURS.ruby),
  },
  {
    id: 'skin',
    label: 'Skin',
    description:
      'A player skin PNG for the mob: 64 by 64 (its second layer, the hat and sleeves, shows too) or an old 64 by 32 one. Leave it empty for a skin drawn in the skin colour.',
    group: 'Mob',
    type: 'image',
    default: null,
    maxBytes: SKIN_MAX_BYTES,
    maxSize: 64,
  },
  {
    id: 'arms',
    label: 'Arms',
    description: 'Slim arms are 3 pixels wide, for slim (Alex-style) skins.',
    group: 'Mob',
    type: 'choice',
    default: 'classic',
    choices: [
      { value: 'classic', label: 'Classic (4 pixels)' },
      { value: 'slim', label: 'Slim (3 pixels)' },
    ],
  },
  {
    id: 'egg_colour',
    label: 'Spawn egg colour',
    group: 'Mob',
    type: 'colour',
    default: hexFromRgb(COLOURS.ruby),
  },
  {
    id: 'egg_spot_colour',
    label: 'Spawn egg spot colour',
    group: 'Mob',
    type: 'colour',
    default: hexFromRgb(EGG_SPOTS),
  },
  {
    id: 'health',
    label: 'Health',
    description: 'Maximum health in half hearts.',
    group: 'Behaviour',
    type: 'number',
    default: 30,
    min: 1,
    max: 1000,
    step: 1,
  },
  {
    id: 'speed',
    label: 'Walking speed',
    description: 'The movement speed attribute; most land mobs use 0.2 to 0.3.',
    group: 'Behaviour',
    type: 'number',
    default: 0.28,
    min: 0.05,
    max: 1,
    step: 0.01,
  },
  {
    id: 'behaviour',
    label: 'Behaviour',
    group: 'Behaviour',
    type: 'choice',
    default: 'neutral',
    choices: [
      { value: 'peaceful', label: 'Peaceful: never fights' },
      { value: 'neutral', label: 'Neutral: fights back when hit' },
      { value: 'hostile', label: 'Hostile: hunts players in the dark' },
      { value: 'archer', label: 'Hostile archer: shoots arrows from a distance' },
    ],
  },
  {
    id: 'spawn_biomes',
    label: 'Spawns in',
    group: 'Spawning',
    type: 'choice',
    default: '#minecraft:is_forest',
    choices: BIOMES.map((biome) => ({ value: biome.tag, label: biome.label })),
  },
  ...variantParameters(LAND_VARIANT_PLACES),
]);

export function customMobBundle(context: BundleContext): ContentBundle {
  const { namespace, projectName } = context;
  const values = readValues(CUSTOM_MOB_PARAMETERS, context);
  const mob = nameForms(stringValue(values, 'mob_name'));
  const skinColour = rgbFromHex(stringValue(values, 'colour'), COLOURS.ruby);
  const picked = decodePngDataUrl(imageValue(values, 'skin') ?? '');
  // A 64 by 64 or a legacy 64 by 32 skin; any other size keeps the placeholder.
  const playerSkin =
    picked !== null && picked.width === 64 && (picked.height === 64 || picked.height === 32)
      ? picked
      : null;
  const slim = stringValue(values, 'arms') === 'slim';
  const eggColour = rgbFromHex(stringValue(values, 'egg_colour'), COLOURS.ruby);
  const eggSpots = rgbFromHex(stringValue(values, 'egg_spot_colour'), EGG_SPOTS);
  const health = numberValue(values, 'health');
  const speed = numberValue(values, 'speed');
  const behaviour = stringValue(values, 'behaviour');
  const biome =
    BIOMES.find((entry) => entry.tag === stringValue(values, 'spawn_biomes')) ??
    (BIOMES[0] as (typeof BIOMES)[number]);
  const archer = behaviour === 'archer';
  const fights = behaviour === 'neutral' || behaviour === 'hostile';
  const hostile = behaviour === 'hostile' || archer;
  const variants = readVariants(values, LAND_VARIANT_PLACES);
  const variantsData = variantsComponent(namespace, mob.id, variants);
  const lastWord = mob.lower.split(' ').at(-1) as string;
  const idOf = (word: string): string => nameForms(word).id;

  const golem = rl(namespace, mob.id);
  const model = rl(namespace, `entity/${mob.id}`);
  const animations = rl(namespace, `entity/${mob.id}_animations`);
  const skin = rl(namespace, `entity/${mob.id}`);
  const egg = rl(namespace, `item/${mob.id}_spawn_egg`);
  const loot = rl(namespace, `entities/${mob.id}`);
  const deathFunction = rl(namespace, `${idOf(lastWord)}/death`);
  const onAttack = rl(namespace, `${mob.id}_attack`);
  const onDeath = rl(namespace, `${mob.id}_death`);
  const goals: JsonObject[] = [
    ...(archer
      ? [{ type: 'ranged_attack', strafe: true, targets: ['minecraft:player'], retaliate: true }]
      : hostile
        ? [{ type: 'melee_attack', targets: ['minecraft:player'], retaliate: true }]
        : fights
          ? [{ type: 'melee_attack', retaliate: true }]
          : []),
    { type: 'wander' },
    { type: 'look_at_player' },
    { type: 'look_around' },
  ];
  const goalsText = archer
    ? 'Its goals run in list order: ranged_attack with minecraft:player as its target means it hunts players, circling them (strafe) and shooting arrows from up to 15 blocks every two seconds with msm:ranged_attack, and with retaliate it also shoots back when hurt; otherwise it wanders and looks about. It holds a bow in its right hand (msm:held_items, drawn at the right_arm bone named in hands) and pulls it while it aims, its arms raised as a skeleton raises them.'
    : hostile
      ? `Its goals run in list order: melee_attack with minecraft:player as its target means it hunts players, and with retaliate it also fights back when hurt, hitting for 4 damage (msm:attack) and firing ${onAttack}; otherwise it wanders and looks about.`
      : fights
        ? `Its goals run in list order: melee_attack with retaliate and no targets means it only fights back when hurt, hitting for 4 damage (msm:attack) and firing ${onAttack}; otherwise it wanders and looks about.`
        : 'Its goals run in list order: it wanders and looks about, and with no melee_attack goal or msm:attack it never fights.';
  const spawnText = `It spawns naturally in ${biome.every} (${biome.tag})${hostile ? ' where it is dark enough for monsters (rule monster)' : ''} in groups of one or two`;
  const category = hostile ? 'monster' : 'creature';
  return {
    elements: [
      packElement(
        namespace,
        `${projectName}: the ${mob.display}, an animated mob`,
        'The pack description shown in the resource pack and data pack lists. The Fabric mod jar leaves pack.mcmeta out and puts the same assets and data inside the jar.',
      ),
      element(
        rl(namespace, 'mod'),
        KINDS.mod,
        {
          mod_id: modIdFromNamespace(namespace),
          version: '1.0.0',
          name: projectName,
          description: `Adds the ${mob.display}, an animated mob that roams ${biome.plural}.`,
          authors: [],
          licence: 'All-Rights-Reserved',
        },
        'The mod metadata, written to fabric.mod.json when you export the Fabric mod jar. New mobs exist only in that jar, which also needs Fabric API, msm_runtime and GeckoLib (both nested in the jar unless you choose to keep them separate). The mod id must stay unique among the mods you install.',
      ),
      element(
        golem,
        KINDS.entity,
        {
          format: 1,
          display_name: mob.display,
          category,
          size: { width: 0.9, height: 1.6 },
          loot_table: loot,
          spawn: {
            biomes: [biome.tag],
            weight: 6,
            min_group: 1,
            max_group: 2,
            ...(hostile ? { rule: 'monster' } : {}),
          },
          spawn_egg: { texture: egg },
          ...(hostile ? { base: 'monster' } : {}),
          components: {
            'msm:health': { max: health },
            'msm:movement': { speed },
            ...(fights ? { 'msm:attack': { damage: 4, on_attack: onAttack } } : {}),
            ...(archer
              ? {
                  'msm:ranged_attack': {
                    projectile: 'minecraft:arrow',
                    damage: 2,
                    interval_ticks: 40,
                    range: 15,
                    sound: 'minecraft:entity.skeleton.shoot',
                  },
                  // The archer holds a bow it pulls while it aims (ADR 0142 D6; B1012).
                  'msm:held_items': { main_hand: { id: 'minecraft:bow' } },
                }
              : {}),
            'msm:ai_goals': { goals },
            ...(variantsData === undefined ? {} : { 'msm:variants': variantsData }),
            'msm:animated_model': {
              model,
              animations,
              texture: skin,
              renderer: 'auto',
              scale: 0.8,
              idle: 'idle',
              walk: 'walk',
              ...(fights ? { attack: 'attack' } : {}),
              ...(archer
                ? { shoot: 'shoot', hands: { right: 'right_arm', left: 'left_arm' } }
                : {}),
            },
            'msm:on_death': { event: onDeath },
          },
          events: {
            ...(fights
              ? {
                  [onAttack]: {
                    actions: [{ type: 'play_sound', sound: 'minecraft:entity.iron_golem.attack' }],
                  },
                }
              : {}),
            [onDeath]: {
              actions: [
                { type: 'spawn_particle', particle: 'minecraft:crit', count: 12, spread: 0.5 },
                { type: 'run_function', function: deathFunction },
              ],
            },
          },
        },
        `A new mob. It is a ${category}${hostile ? ' (base monster: an enemy removed in Peaceful)' : ''} with a 0.9 by 1.6 block hitbox, ${health} health (${health / 2} hearts) and a walking speed of ${speed}. ${goalsText} ${spawnText}, has a spawn egg with its own texture, drops the loot table ${loot}, and its death event spawns sparks and runs a function.${variantNotes(variants)} msm:animated_model names the model, animation set and texture with renderer auto (GeckoLib where the target has it, the runtime's own renderer elsewhere); scale 0.8 shrinks the two-block biped model to the hitbox. Export the Fabric mod jar to try it in game.`,
      ),
      element(
        model,
        KINDS.geoModel,
        bipedGeometry(mob.id, {
          ...(playerSkin === null
            ? {}
            : { layout: playerSkin.height === 32 ? 'legacy' : 'modern', overlay: true }),
          ...(slim ? { slim: true } : {}),
        }),
        `The geo model: a biped with body, head, arm and leg bones over ${playerSkin?.height === 32 ? 'an old 64x32 player skin (the left arm and leg mirror the right ones)' : playerSkin === null ? 'a 64x64 texture' : 'a 64x64 player skin, with its second layer (hat, jacket, sleeves and trousers) as slightly larger cubes'}${slim ? ', with slim 3-pixel arms' : ''}. Replace it with your own by importing a Blockbench model; keep the bone names, or update the animations to match.`,
      ),
      element(
        animations,
        KINDS.animation,
        archer ? bipedPresetAnimations() : bipedAnimations(fights),
        `The animation set the entity plays: idle while standing, walk while moving${fights ? ' and attack when it hits' : ''}${archer ? ' and shoot when it fires an arrow (the set also has sit and attack)' : ''}. Each animation moves bones of the geo model by name with keyframes in seconds.`,
      ),
      element(
        loot,
        KINDS.lootTable,
        {
          type: 'minecraft:entity',
          pools: [
            {
              rolls: 1,
              entries: [
                {
                  type: 'minecraft:item',
                  name: 'minecraft:emerald',
                  modifier: [
                    {
                      type: 'minecraft:set_count',
                      count: { type: 'minecraft:uniform', min: 0, max: 2 },
                    },
                  ],
                },
              ],
            },
          ],
          random_sequence: loot,
        },
        `What the ${mob.display} drops: up to two emeralds. The entity names this table in its loot_table field; without it the mob would drop nothing.`,
      ),
      element(
        deathFunction,
        KINDS.function,
        {
          lines: [
            'playsound minecraft:entity.iron_golem.death neutral @a ~ ~ ~ 1 1.2',
            'particle minecraft:poof ~ ~1 ~ 0.4 0.6 0.4 0.02 16',
          ],
        },
        `The function the death event runs, at the ${lastWord} as it dies: a deeper death sound and a puff of smoke.`,
      ),
    ],
    assets: [
      playerSkin === null
        ? skinTexture(namespace, `entity/${mob.id}`, skinColour)
        : { namespace, path: `textures/entity/${mob.id}.png`, bytes: playerSkin.bytes },
      ...variants.map((variant) => {
        const picture = decodePngDataUrl(variant.picture ?? '');
        return picture !== null &&
          picture.width === 64 &&
          picture.height === (playerSkin?.height ?? 64)
          ? {
              namespace,
              path: `textures/entity/${mob.id}_${variant.id}.png`,
              bytes: picture.bytes,
            }
          : skinTexture(namespace, `entity/${mob.id}_${variant.id}`, variant.colour);
      }),
      texture(namespace, `item/${mob.id}_spawn_egg`, 'egg', eggColour, eggSpots),
    ],
  };
}
