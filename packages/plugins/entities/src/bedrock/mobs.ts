/**
 * `msm:entity` to Bedrock's behaviour and client entity files and its spawn egg (ADR 0155 D6,
 * A3, A13).
 *
 * What goes: the behaviour file (identifier, spawnable when it has an egg, summonable; health,
 * movement and walking navigation, physics, its hitbox, its melee damage, its drops, its
 * families, each goal with a Bedrock twin by the facts' goal table with its settings by the
 * facts' field names, a target selector for an attack goal's targets, breeding, taming and
 * riding where the facts name them), the client entity (the mod's own geometry, the mob's
 * picture, the vanilla render controller and material by the facts' names, its idle and walk
 * animations with a generated controller, its size, its spawn egg's picture or two colours), its
 * spawn rules (`spawn-rules.ts`), its English names and its sounds as shared entries.
 *
 * What does not, each by name (`notes.ts`): a mob drawn with Minecraft's own body (vetoable
 * default 7, EL5; reserve B1329), a goal without a twin (EL6), MSM's events and the components
 * MSM's mod runs (EL1), traders, and every setting a Bedrock component is not given. Vanilla
 * items in a goal, breeding or taming list are references the host resolves (`BedrockRef`, A4).
 *
 * Kept short: it is a lazy chunk of the app's renderer, within the plan's 8 KB share.
 */
import {
  type BedrockFile,
  type BedrockLeftOut,
  type BedrockLeftOutReason,
  type BedrockLowerContext,
  type BedrockLowering,
  type BedrockSharedEntry,
  bedrockRef,
  type Element,
  type Json,
  type JsonObject,
} from '@msm/plugin-api';
import {
  animationName,
  bedrockIdOf,
  controllerName,
  entityPicturePath,
  geometryName,
  splitId,
} from './names';
import { type Note, noter, num, rec, say, str, wholly } from './notes';
import { spawnRules } from './spawn-rules';

/** Whether an id is Minecraft's own. */
const isMinecraft = (id: string): boolean => splitId(id).namespace === 'minecraft';

/** The components MSM's mod runs and Bedrock is not given, by reason (EL1). */
const LEFT_OUT: Readonly<Record<string, BedrockLeftOutReason>> = {
  'msm:boss_bar': 'no-runtime',
  'msm:bucketable': 'no-runtime',
  'msm:held_items': 'not-yet',
  'msm:particles': 'java-only',
  'msm:ranged_attack': 'not-yet',
  'msm:shoulder_riding': 'no-runtime',
  'msm:storage': 'no-runtime',
  'msm:trader': 'java-only',
  'msm:variants': 'not-yet',
};

/** The components that go, in part or whole, by the lines below. */
const GOES = new Set([
  'msm:ai_goals',
  'msm:animated_model',
  'msm:attack',
  'msm:breedable',
  'msm:health',
  'msm:movement',
  'msm:rideable',
  'msm:tameable',
]);

/** The settings of the components that go which Bedrock's components are not given. */
const SETTINGS: Readonly<Record<string, readonly string[]>> = {
  'msm:animated_model': ['transition_ticks'],
  'msm:attack': ['knockback'],
  'msm:movement': [
    'breathes_air',
    'dry_out_ticks',
    'flying_speed',
    'hover_height',
    'hovers',
    'knockback_resistance',
    'step_height',
  ],
};

/** A melee goal's fields that go to Bedrock's target selector, not to its behaviour. */
const TARGET_FIELDS = ['must_see', 'retaliate', 'targets'];

/** One mob's lowering: its context and its notes. */
interface Mob {
  readonly context: BedrockLowerContext;
  readonly note: Note;
}

/**
 * Filters for a list of mobs by family (the player's, or a mod mob's name); the others noted at
 * their place in the list (`at`, the list's JSON pointer).
 */
function filtersOf(ids: Json | undefined, part: string, at: string, mob: Mob): JsonObject[] {
  const families = new Set<string>();
  for (const [index, id] of (Array.isArray(ids) ? ids : []).entries()) {
    if (typeof id !== 'string') continue;
    if (id === 'minecraft:player') families.add('player');
    else if (isMinecraft(id))
      mob.note(`${part} on ${id}`, 'not-checked', undefined, `${at}/${index}`);
    else if (mob.context.projectElement('msm:entity', id) === undefined) {
      mob.note(
        `${part} on ${id}`,
        'missing-name',
        `the mod has no mob called ${id}`,
        `${at}/${index}`,
      );
    } else families.add(splitId(bedrockIdOf(id, mob.context.facts.identifiers)).path);
  }
  return [...families].map((value) => ({
    filters: { subject: 'other', test: 'is_family', value },
  }));
}

/**
 * References to a list of items for the host to resolve, each with its place in the list (`at`,
 * the list's JSON pointer); item tags noted.
 */
function itemsOf(ids: Json | undefined, part: string, at: string, mob: Mob): Json[] {
  const out: Json[] = [];
  for (const [index, id] of (Array.isArray(ids) ? ids : []).entries()) {
    if (typeof id !== 'string') continue;
    if (id.startsWith('#')) {
      mob.note(
        `${part} with ${id}`,
        'no-component',
        'Bedrock takes single items here',
        `${at}/${index}`,
      );
    } else out.push(bedrockRef('item', id, undefined, `${at}/${index}`));
  }
  return out;
}

/** Where a mob component is in the element's data. */
const COMPONENT_AT = (name: string): string => `/components/${name}`;
/** Where the goals' list is. */
const GOALS_AT = `${COMPONENT_AT('msm:ai_goals')}/goals`;

/** The goals with a Bedrock twin and the target selector, into `components`; the others noted. */
function lowerGoals(
  components: JsonObject,
  list: Json | undefined,
  range: Json | undefined,
  mob: Mob,
): void {
  const entities = mob.context.facts.entities;
  const targets: JsonObject[] = [];
  let first: number | undefined;
  let mustSee = true;
  (Array.isArray(list) ? list : []).forEach((one, index) => {
    const goal = rec(one);
    const type = str(goal.type);
    if (type === undefined) return;
    const label = `the goal "${say(type)}"`;
    const at = `${GOALS_AT}/${index}`;
    const twin = entities.goals[type];
    if (!twin || type === 'ranged_attack') {
      mob.note(label, twin ? 'not-yet' : 'no-twin', undefined, at);
      return;
    }
    const melee = type === 'melee_attack';
    const priority = num(goal.priority) ?? index;
    const behaviour: JsonObject = {};
    const unmapped: string[] = [];
    for (const field of Object.keys(goal).sort()) {
      if (field === 'type' || field === 'priority' || (melee && TARGET_FIELDS.includes(field))) {
        continue;
      }
      const name = twin.parameters[field];
      const value = goal[field] ?? null;
      if (name === undefined) {
        unmapped.push(say(field));
        continue;
      }
      const listed =
        field === 'from'
          ? filtersOf(value, label, `${at}/from`, mob)
          : field === 'items'
            ? itemsOf(value, label, `${at}/items`, mob)
            : undefined;
      if (listed?.length === 0) {
        mob.note(
          label,
          'missing-name',
          'none of its mobs or items goes to Bedrock',
          `${at}/${field}`,
        );
        return;
      }
      behaviour[name] = listed ?? value;
    }
    behaviour[twin.parameters.priority ?? 'priority'] = priority;
    components[twin.behaviour] = behaviour;
    if (unmapped.length > 0) {
      mob.note(
        `${label}'s ${unmapped.join(', ')}`,
        'no-component',
        'Bedrock has no such setting',
        at,
      );
    }
    if (!melee) return;
    for (const filter of filtersOf(goal.targets, label, `${at}/targets`, mob)) {
      targets.push(typeof range === 'number' ? { ...filter, max_dist: range } : filter);
      first = Math.min(first ?? priority, priority);
      if (goal.must_see === false) mustSee = false;
    }
    if (goal.retaliate === true) {
      mob.note(`${label}'s fighting back`, 'not-yet', undefined, `${at}/retaliate`);
    }
  });
  if (first !== undefined) {
    components[entities.components.nearestAttackableTarget] = {
      entity_types: targets,
      must_see: mustSee,
      priority: first,
    };
  }
}

/** Breeding, taming and riding, where the facts name them; what they leave out noted. */
function lowerTogether(
  components: JsonObject,
  mobComponents: JsonObject,
  height: number,
  mob: Mob,
): void {
  const names = mob.context.facts.entities.components;
  const id = mob.context.bedrockId;
  const breedable = mobComponents['msm:breedable'];
  if (breedable !== undefined) {
    const at = COMPONENT_AT('msm:breedable');
    const items = itemsOf(rec(breedable).items, 'breeding', `${at}/items`, mob);
    if (items.length === 0) {
      mob.note('breeding', 'missing-name', 'none of its breeding items goes to Bedrock', at);
    } else {
      components[names.breedable] = {
        breed_items: items,
        breeds_with: { baby_type: id, mate_type: id },
        require_tame: false,
      };
      mob.note('its babies growing up', 'no-component', 'they are born grown up on Bedrock', at);
    }
  }
  const tameable = mobComponents['msm:tameable'];
  if (tameable !== undefined) {
    const at = COMPONENT_AT('msm:tameable');
    const items = itemsOf(rec(tameable).items, 'taming', `${at}/items`, mob);
    if (items.length === 0) {
      mob.note('taming', 'missing-name', 'none of its taming items goes to Bedrock', at);
    } else {
      components[names.tameable] = {
        probability: num(rec(tameable).chance) ?? 0.33,
        tame_items: items,
      };
      mob.note('sitting, following and defending once tamed', 'no-component', undefined, at);
    }
  }
  const rideable = mobComponents['msm:rideable'];
  if (rideable !== undefined) {
    const seats = Math.max(1, num(rec(rideable).passengers) ?? 1);
    const position = rec(rideable).rider_offset ?? [0, height, 0];
    components[names.rideable] = {
      family_types: ['player'],
      seat_count: seats,
      seats: Array.from({ length: seats }, () => ({ position })),
    };
    mob.note('steering it with a saddle', 'no-component', undefined, COMPONENT_AT('msm:rideable'));
  }
}

/** The behaviour file's components; what Bedrock is not given noted. */
function behaviourOf(data: JsonObject, element: Element, mob: Mob): JsonObject {
  const { facts, bedrockId, projectElement } = mob.context;
  const names = facts.entities.components;
  const mobComponents = rec(data.components);
  const movement = rec(mobComponents['msm:movement']);
  const size = rec(data.size);
  const height = num(size.height) ?? 1.8;
  const health = num(rec(mobComponents['msm:health']).max) ?? 20;
  const families = [splitId(bedrockId).path, 'mob'];
  if (data.base === 'monster' || data.category === 'monster') families.push('monster');
  const components: JsonObject = {
    [names.health]: { max: health, value: health },
    [names.movement]: { value: num(movement.speed) ?? 0.25 },
    [names.movementBasic]: {},
    [names.navigationWalk]: {},
    [names.jumpStatic]: {},
    [names.physics]: {},
    [names.pushable]: { is_pushable: true, is_pushable_by_piston: true },
    [names.collisionBox]: { height, width: num(size.width) ?? 0.6 },
    [names.typeFamily]: { family: families },
  };
  const attack = mobComponents['msm:attack'];
  if (attack !== undefined) components[names.attack] = { damage: num(rec(attack).damage) ?? 0 };
  const mode = str(movement.mode) ?? 'walk';
  if (mode !== 'walk') {
    mob.note(
      `moving by "${mode}" (it walks instead)`,
      'not-yet',
      undefined,
      `${COMPONENT_AT('msm:movement')}/mode`,
    );
  }

  lowerGoals(components, rec(mobComponents['msm:ai_goals']).goals, movement.follow_range, mob);
  lowerTogether(components, mobComponents, height, mob);

  // Its drops: the mod's loot table at the path loot tables take on Bedrock.
  const own = splitId(element.id);
  const table = str(data.loot_table) ?? `${own.namespace}:entities/${own.path}`;
  const tableAt = data.loot_table === undefined ? undefined : '/loot_table';
  if (isMinecraft(table)) mob.note('its drops', 'not-checked', undefined, tableAt);
  else if (projectElement('minecraft:loot_table', table) !== undefined) {
    const { namespace, path } = splitId(table);
    components[names.loot] = {
      table: `${facts.paths.behaviour.lootTables}/${namespace}/${path}.json`,
    };
  } else if (data.loot_table !== undefined) {
    mob.note('its drops', 'missing-name', `the mod has no loot table ${table}`, tableAt);
  }

  // Each setting Bedrock is not given, one part a field so a Studio can mark it (ADR 0160 D6).
  const dropped: [string, string][] = [];
  for (const [name, fields] of Object.entries(SETTINGS)) {
    for (const field of fields) {
      if (rec(mobComponents[name])[field] !== undefined) {
        dropped.push([field, `${COMPONENT_AT(name)}/${field}`]);
      }
    }
  }
  const movementAt = COMPONENT_AT('msm:movement');
  if (movement.fire_immune === true) dropped.push(['fire_immune', `${movementAt}/fire_immune`]);
  if (movement.swims === false) dropped.push(['swims', `${movementAt}/swims`]);
  if (movement.follow_range !== undefined && !components[names.nearestAttackableTarget]) {
    dropped.push(['follow_range', `${movementAt}/follow_range`]);
  }
  if (data.eye_height !== undefined) dropped.push(['eye_height', '/eye_height']);
  if (rec(data.sounds).ambient_interval_ticks !== undefined) {
    dropped.push(['ambient_interval_ticks', '/sounds/ambient_interval_ticks']);
  }
  for (const [field, at] of dropped) {
    mob.note(`its setting ${say(field)}`, 'no-component', 'Bedrock is not given it', at);
  }
  const events = Object.keys(rec(data.events)).length > 0;
  const onComponent = Object.keys(mobComponents)
    .sort()
    .find((name) => /"(msm:)?on_/.test(JSON.stringify({ [name]: mobComponents[name] })));
  if (events || onComponent !== undefined) {
    mob.note(
      'its events',
      'no-runtime',
      undefined,
      events ? '/events' : COMPONENT_AT(onComponent as string),
    );
  }
  for (const name of Object.keys(mobComponents).sort()) {
    if (!GOES.has(name) && !name.startsWith('msm:on_')) {
      mob.note(
        `its ${say(name.slice(name.indexOf(':') + 1))}`,
        LEFT_OUT[name] ?? 'no-component',
        undefined,
        COMPONENT_AT(name),
      );
    }
  }
  return components;
}

/** The client entity's animations and the generated controller; the others noted. */
function animationsOf(look: JsonObject, description: JsonObject, mob: Mob): BedrockFile[] {
  const { facts, bedrockId, projectElement } = mob.context;
  const set = str(look.animations) ?? '';
  const stored = rec(rec(projectElement('msm:animation', set)?.data).animations);
  const animations: JsonObject = {};
  for (const role of ['idle', 'walk', 'attack', 'sit', 'fly', 'swim', 'shoot']) {
    const key = str(look[role]);
    if (key === undefined) continue;
    const at = `${COMPONENT_AT('msm:animated_model')}/${role}`;
    if (role !== 'idle' && role !== 'walk')
      mob.note(`its ${role} animation`, 'not-yet', undefined, at);
    else if (stored[key] === undefined) {
      mob.note(`its ${role} animation`, 'missing-name', `its animations have no "${key}"`, at);
    } else animations[role] = animationName(bedrockIdOf(set, facts.identifiers), key);
  }
  const scripts = rec(description.scripts);
  description.scripts = scripts;
  if (animations.walk === undefined) {
    if (animations.idle !== undefined) {
      description.animations = animations;
      scripts.animate = ['idle'];
    }
    return [];
  }
  const controller = controllerName(bedrockId);
  description.animations = { ...animations, move: controller };
  scripts.animate = ['move'];
  const { namespace, path } = splitId(bedrockId);
  return [
    {
      pack: 'resources',
      path: `${facts.paths.resources.animationControllers}/${namespace}/${path}.animation_controllers.json`,
      contents: {
        json: {
          format_version: facts.formatVersions.animation_controller,
          animation_controllers: {
            [controller]: {
              initial_state: 'default',
              states: {
                default: {
                  animations: animations.idle === undefined ? [] : ['idle'],
                  transitions: [{ walking: 'query.modified_move_speed > 0.1' }],
                },
                walking: {
                  animations: ['walk'],
                  transitions: [{ default: 'query.modified_move_speed <= 0.1' }],
                },
              },
            },
          },
        },
      },
    },
  ];
}

/**
 * Two colours for a spawn egg without a picture of its own (Bedrock draws an egg from two), the
 * same for the same mob every time.
 */
export function eggColours(id: string): JsonObject {
  let hash = 0x811c9dc5;
  for (const char of id) hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 0x01000193) >>> 0;
  const colour = (value: number): string => `#${(value & 0xffffff).toString(16).padStart(6, '0')}`;
  return { base_color: colour(hash), overlay_color: colour((hash >>> 8) ^ 0xa5a5a5) };
}

/** The mob's part of the add-on. */
export function lowerMob(element: Element, context: BedrockLowerContext): BedrockLowering {
  const data = rec(element.data);
  const look = rec(rec(data.components)['msm:animated_model']);
  const model = str(look.model) ?? 'minecraft:';
  const texture = str(look.texture) ?? '';
  const geometry = rec(context.projectElement('msm:geo_model', model)?.data)['minecraft:geometry'];
  if (isMinecraft(model)) {
    return wholly(
      element,
      'minecraft-body',
      "It is drawn with Minecraft's own body, whose Bedrock name MSM has not checked yet; give it a model of its own to export it.",
    );
  }
  if (!Array.isArray(geometry) || geometry.length === 0) {
    return wholly(
      element,
      'missing-name',
      `Its model ${model} is not in the mod, or holds nothing.`,
    );
  }
  if (texture !== '' && isMinecraft(texture)) {
    return wholly(
      element,
      'not-checked',
      `It draws Minecraft's own picture ${texture}, whose Bedrock name MSM has not checked yet.`,
    );
  }
  if (context.pictureOf(texture) === undefined) {
    return wholly(element, 'missing-name', `Its picture ${texture} is not in the mod.`);
  }

  const { facts, bedrockId } = context;
  const leftOut: BedrockLeftOut[] = [];
  const mob: Mob = { context, note: noter(element, leftOut) };
  const { namespace, path } = splitId(bedrockId);
  const resources = facts.paths.resources;
  const egg = data.spawn_egg ?? {};
  const files: BedrockFile[] = [
    {
      pack: 'behaviour',
      path: `${facts.paths.behaviour.entities}/${namespace}/${path}.json`,
      contents: {
        json: {
          format_version: facts.formatVersions.entity,
          'minecraft:entity': {
            description: {
              identifier: bedrockId,
              is_experimental: false,
              is_spawnable: egg !== false,
              is_summonable: true,
            },
            components: behaviourOf(data, element, mob),
          },
        },
      },
    },
  ];

  const description: JsonObject = {
    identifier: bedrockId,
    materials: { default: facts.entities.materials.cutout },
    textures: { default: entityPicturePath(texture, resources.entityTextures) },
    geometry: { default: geometryName(bedrockIdOf(model, facts.identifiers)) },
    render_controllers: [facts.entities.renderController],
  };
  const scale = num(look.scale);
  if (scale !== undefined && scale !== 1) description.scripts = { scale: String(scale) };
  const controller = animationsOf(look, description, mob);
  if (Object.keys(rec(description.scripts)).length === 0) delete description.scripts;

  const entries: BedrockSharedEntry[] = [];
  const eggPicture = str(rec(egg).texture);
  const eggName = eggPicture === undefined ? undefined : context.pictureOf(eggPicture);
  if (egg !== false) {
    if (eggPicture !== undefined && eggName !== undefined) {
      const picture = splitId(eggPicture);
      description.spawn_egg = { texture: eggName };
      entries.push({
        kind: 'picture',
        list: 'item',
        name: eggName,
        java: `assets/${picture.namespace}/textures/${picture.path}.png`,
      });
    } else {
      if (eggPicture !== undefined) {
        mob.note(
          `its spawn egg's picture ${eggPicture}`,
          isMinecraft(eggPicture) ? 'not-checked' : 'missing-name',
          undefined,
          '/spawn_egg/texture',
        );
      }
      description.spawn_egg = eggColours(element.id);
    }
    if ((str(rec(egg).creative_tab) ?? 'minecraft:spawn_eggs') !== 'minecraft:spawn_eggs') {
      mob.note(
        "its spawn egg's tab",
        'no-component',
        'Bedrock keeps spawn eggs together',
        '/spawn_egg/creative_tab',
      );
    }
  }
  files.push({
    pack: 'resources',
    path: `${resources.clientEntities}/${namespace}/${path}${facts.paths.extensions.clientEntity}`,
    contents: {
      json: {
        format_version: facts.formatVersions.client_entity,
        'minecraft:client_entity': { description },
      },
    },
  });
  files.push(...controller);
  const rule = spawnRules(data, context, mob.note);
  if (rule !== undefined) files.push(rule);

  // Its English names, and its sounds (Minecraft's own not checked yet, EL16).
  const code = facts.languages.fromJava.en_us;
  const keys = facts.languages.keys;
  const name = str(data.display_name);
  const eggText = str(rec(egg).display_name) ?? (name && `${name} Spawn Egg`);
  const names: [string, string | undefined][] = [
    [keys.entity, name],
    [keys.spawnEgg, egg === false ? undefined : eggText],
  ];
  for (const [key, text] of names) {
    if (code !== undefined && text !== undefined) {
      const line = key.replace('<identifier>', bedrockId);
      entries.push({ kind: 'language', pack: 'resources', code, key: line, text });
    }
  }
  const sounds = rec(data.sounds);
  for (const event of ['ambient', 'hurt', 'death', 'step']) {
    const sound = str(sounds[event]);
    if (sound === undefined) continue;
    if (isMinecraft(sound)) {
      mob.note(`its ${event} sound ${sound}`, 'not-checked', undefined, `/sounds/${event}`);
    } else entries.push({ kind: 'entity_sound', entity: bedrockId, event, sound });
  }
  return { files, entries, leftOut };
}
