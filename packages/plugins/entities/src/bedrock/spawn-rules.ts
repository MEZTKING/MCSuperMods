/**
 * A mob's spawn data to a Bedrock spawn rules file (ADR 0155 D6, A3, A13).
 *
 * The rule takes its population from the mob's spawn group by the facts' pairing, its weight and
 * herd size, the surface, a brightness filter for Java's monster and animal checks, and a
 * `minecraft:biome_filter` testing each biome with the facts' biome test. A Java biome goes by its
 * own name when the facts name a Bedrock biome of it (whether that name is also a tag is B1330's
 * to confirm; the user's check spawns by rule); a Java biome tag (EL16), a biome Bedrock lacks and
 * a biome of the mod's own are left out by name, and a rule left with no biome is left out whole:
 * the mob then comes only from its spawn egg.
 */
import type {
  BedrockFile,
  BedrockLeftOutReason,
  BedrockLowerContext,
  JsonObject,
} from '@msm/plugin-api';
import { splitId } from './names';
import { type Note, num, rec, say, str } from './notes';

/** Java's monster check (dark) and animal check (light), as Bedrock's own mobs filter them. */
const DARK: JsonObject = { adjust_for_weather: true, max: 7, min: 0 };
const LIGHT: JsonObject = { adjust_for_weather: false, max: 15, min: 7 };

/** The rule of a mob with no egg of its own to fall back on, in words. */
const EGG_ONLY = 'so it comes only from its spawn egg';

/**
 * The spawn rules file of a mob, from its `spawn` and `category`; nothing for a mob that spawns
 * by no rule, or one whose rule is left out (named through `note`).
 */
export function spawnRules(
  data: JsonObject,
  context: BedrockLowerContext,
  note: Note,
): BedrockFile | undefined {
  const spawn = data.spawn;
  if (spawn === undefined) return undefined;
  const { facts, bedrockId } = context;
  const rules = facts.spawnRules;
  const conditions = rules.conditions;
  const spawnData = rec(spawn);
  const whole = (reason: BedrockLeftOutReason, why: string, at = '/spawn'): undefined => {
    note('its spawn rule', reason, `${why}, ${EGG_ONLY}`, at);
  };

  const category = str(data.category) ?? 'creature';
  const population = rules.populations[category];
  if (population === undefined) {
    return whole(
      'no-component',
      `Bedrock has no spawn group like "${say(category)}"`,
      data.category === undefined ? '/spawn' : '/category',
    );
  }
  const placement = str(spawnData.placement) ?? 'on_ground';
  if (placement === 'in_water' || placement === 'in_lava') {
    return whole('not-yet', `spawning ${say(placement)} is not written yet`, '/spawn/placement');
  }

  const biomes: string[] = [];
  let first: BedrockLeftOutReason | undefined;
  const listed = Array.isArray(spawnData.biomes) ? spawnData.biomes : [];
  for (const [index, java] of listed.entries()) {
    if (typeof java !== 'string') continue;
    const { namespace, path } = splitId(java);
    const [reason, why]: [BedrockLeftOutReason?, string?] = java.startsWith('#')
      ? ['not-checked', "MSM has not checked Bedrock's biome tags yet"]
      : namespace !== 'minecraft'
        ? ['java-only', "the mod's own biomes stay Java-only"]
        : facts.names.biomes.includes(`minecraft:${path}`)
          ? []
          : ['missing-name', `Bedrock has no biome called ${java}`];
    if (reason === undefined) {
      if (!biomes.includes(path)) biomes.push(path);
    } else {
      first ??= reason;
      note(`spawning in ${java}`, reason, why, `/spawn/biomes/${index}`);
    }
  }
  if (biomes.length === 0) {
    return whole(
      first ?? 'missing-name',
      'none of its biomes has a Bedrock name MSM can give',
      spawnData.biomes === undefined ? '/spawn' : '/spawn/biomes',
    );
  }

  const rule = str(spawnData.rule) ?? 'mob';
  const condition: JsonObject = { [conditions.spawnsOnSurface]: {} };
  if (placement !== 'on_ground') {
    note('spawning off the surface', 'no-component', undefined, '/spawn/placement');
  }
  if (rule === 'monster' || rule === 'surface_monster') {
    condition[conditions.brightnessFilter] = DARK;
  } else if (rule === 'animal') {
    condition[conditions.brightnessFilter] = LIGHT;
    note('spawning only on grass', 'no-component', undefined, '/spawn/rule');
  } else if (rule !== 'mob' && rule !== 'always' && rule !== 'any_light_monster') {
    note(`Java's "${say(rule)}" spawn check`, 'no-component', undefined, '/spawn/rule');
  }
  if ((str(spawnData.heightmap) ?? 'motion_blocking_no_leaves') !== 'motion_blocking_no_leaves') {
    note('its spawn height map', 'no-component', undefined, '/spawn/heightmap');
  }
  const smallest = num(spawnData.min_group) ?? 1;
  condition[conditions.weight] = { default: num(spawnData.weight) ?? 1 };
  condition[conditions.herd] = {
    max_size: Math.max(smallest, num(spawnData.max_group) ?? smallest),
    min_size: smallest,
  };
  const tests = biomes.map((value) => ({ test: rules.biomeTest, value }));
  condition[conditions.biomeFilter] = tests.length === 1 ? (tests[0] ?? {}) : { any_of: tests };

  const { namespace, path } = splitId(bedrockId);
  return {
    pack: 'behaviour',
    path: `${facts.paths.behaviour.spawnRules}/${namespace}/${path}.json`,
    contents: {
      json: {
        format_version: facts.formatVersions.spawn_rules,
        'minecraft:spawn_rules': {
          description: { identifier: bedrockId, population_control: population },
          conditions: [condition],
        },
      },
    },
  };
}
