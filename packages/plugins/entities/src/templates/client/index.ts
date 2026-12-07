/**
 * "New element" templates of the client batch (ADR 0142 D6, D7; B1012; category "Entities"): an
 * archer that holds a bow at its hand bones and aims it while it charges, and a mob with three
 * variants of which two have a model and size of their own. They use vanilla ids only, plus ids
 * derived from the new element's own id: the model `<ns>:entity/<path>`, animation set
 * `<ns>:entity/<path>_animations`, texture `<ns>:entity/<path>`, egg texture
 * `<ns>:item/<path>_spawn_egg`, and for the variants the models and textures
 * `<ns>:entity/<path>_small` and `<ns>:entity/<path>_big`. None of those exist until the user adds
 * or imports them, so the validators report them; each description says so.
 */
import type { ElementTemplate, JsonObject, TemplateContext } from '@msm/plugin-api';
import { ENTITY_KIND } from '../../kinds';
import { displayName } from '../index';

/** The picker category, as the other mob templates. */
export const CLIENT_MOB_TEMPLATE_CATEGORY = 'Entities';

const MODEL_NOTE =
  'Its model and animations are named after the mob and are reported missing until you add or import them (for example from Blockbench).';

/** The bones a biped holds its items at: Blockbench's and the library's arm names. */
export const BIPED_HANDS = Object.freeze({ right: 'right_arm', left: 'left_arm' });

const own = (context: TemplateContext): string => `${context.namespace}:entity/${context.path}`;

const eggTexture = (context: TemplateContext): string =>
  `${context.namespace}:item/${context.path}_spawn_egg`;

/** The `msm:animated_model` of a template, with ids derived from the element's own id. */
function mobModel(context: TemplateContext, extra: JsonObject = {}): JsonObject {
  return {
    model: own(context),
    animations: `${own(context)}_animations`,
    texture: own(context),
    renderer: 'auto',
    idle: 'idle',
    walk: 'walk',
    ...extra,
  };
}

export const clientMobTemplates: readonly ElementTemplate[] = Object.freeze([
  {
    id: 'msm_entity_bow_archer',
    kind: ENTITY_KIND,
    category: CLIENT_MOB_TEMPLATE_CATEGORY,
    title: 'Archer with a bow',
    description: `A skeleton-like monster that holds a bow in its right hand, pulls it while it takes aim (its arms raised as a skeleton's, or its own aim animation) and shoots arrows at players from a distance; it drops the bow now and then when a player kills it. The bow is drawn at the model's right_arm bone. ${MODEL_NOTE}`,
    data: (context) => ({
      format: 1,
      display_name: displayName(context.path),
      base: 'monster',
      category: 'monster',
      size: { width: 0.6, height: 1.99 },
      spawn: {
        biomes: ['#minecraft:is_overworld'],
        weight: 40,
        min_group: 1,
        max_group: 2,
        rule: 'monster',
      },
      spawn_egg: { texture: eggTexture(context) },
      sounds: {
        ambient: 'minecraft:entity.skeleton.ambient',
        hurt: 'minecraft:entity.skeleton.hurt',
        death: 'minecraft:entity.skeleton.death',
        step: 'minecraft:entity.skeleton.step',
      },
      components: {
        'msm:health': { max: 20 },
        'msm:movement': { speed: 0.25, follow_range: 16 },
        'msm:ranged_attack': {
          projectile: 'minecraft:arrow',
          damage: 2,
          speed: 1.6,
          inaccuracy: 6,
          interval_ticks: 40,
          charge_ticks: 20,
          range: 15,
          sound: 'minecraft:entity.skeleton.shoot',
        },
        'msm:held_items': { main_hand: { id: 'minecraft:bow' }, drop_chance: 0.085 },
        'msm:ai_goals': {
          goals: [
            {
              type: 'ranged_attack',
              speed: 1,
              strafe: true,
              targets: ['minecraft:player'],
              retaliate: true,
            },
            { type: 'wander', speed: 1 },
            { type: 'look_at_player', distance: 8 },
            { type: 'look_around' },
          ],
        },
        'msm:animated_model': mobModel(context, { shoot: 'shoot', hands: { ...BIPED_HANDS } }),
      },
    }),
  },
  {
    id: 'msm_entity_model_variants',
    kind: ENTITY_KIND,
    category: CLIENT_MOB_TEMPLATE_CATEGORY,
    title: 'Mob with three models',
    description: `A passive creature that spawns in one of three looks: its own, a small one of its own model at 0.6 times the size, and a big one of its own model at 1.5 times the size, with the hitbox following. The variants' models and pictures (<its name>_small, <its name>_big) are reported missing until you add them too. ${MODEL_NOTE}`,
    data: (context) => ({
      format: 1,
      display_name: displayName(context.path),
      category: 'creature',
      size: { width: 0.9, height: 1.4 },
      spawn: { biomes: ['#minecraft:is_forest'], weight: 8, min_group: 2, max_group: 4 },
      spawn_egg: { texture: eggTexture(context) },
      components: {
        'msm:health': { max: 10 },
        'msm:movement': { speed: 0.25 },
        'msm:ai_goals': {
          goals: [{ type: 'wander' }, { type: 'look_at_player' }, { type: 'look_around' }],
        },
        'msm:variants': {
          choose: 'random',
          variants: [
            { id: 'default', texture: own(context), weight: 2 },
            {
              id: 'small',
              texture: `${own(context)}_small`,
              geometry: `${own(context)}_small`,
              scale: 0.6,
            },
            {
              id: 'big',
              texture: `${own(context)}_big`,
              geometry: `${own(context)}_big`,
              scale: 1.5,
            },
          ],
        },
        'msm:animated_model': mobModel(context),
      },
    }),
  },
]);
