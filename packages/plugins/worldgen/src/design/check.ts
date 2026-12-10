/**
 * The checks of `msm:world_design` the schema cannot make (ADR 0139; B923; the Nether, the End
 * and the peaks warning B1034): the `msm.worldgen.world-design` validator's work, in a module of
 * its own that `../validators.ts` loads by `import()` only when the project has a world design
 * (B1034b, ADR 0139 D27), so its messages and the lowering's helpers it reads (the design
 * context, the climate table, the land kinds' biomes) stay out of the app's first paint. The
 * codes are `WORLD_DESIGN_PROBLEM_CODES` in `../validators.ts`.
 */
import type { Element, Json, Problem, ResourceLocation, TargetFacts } from '@msm/plugin-api';
import { featureOrder, isRecord, isSolidBlockId, ofKind } from '../validators';
import { climateShare } from './biomes';
import { DEFAULT_SEA_LEVEL, designContext, OVERWORLD_HEIGHT, OVERWORLD_MIN_Y } from './context';
import { landBiomes } from './lands';
import {
  WORLD_DESIGN_KIND_ID,
  WORLD_DESIGN_RANGES,
  type WorldDesignData,
  type WorldDesignDimensionBiomes,
} from './types';

const BIOME = 'minecraft:worldgen/biome';

/** A land kind id: lower case letters, digits and `_`. */
const LAND_ID = /^[a-z0-9_]+$/;

/** The controls each kind of land leaves alone, by JSON pointer, with their plain names. */
const HIDDEN_CONTROLS: Readonly<Record<string, readonly (readonly [string, string])[]>> = {
  minecraft: [
    ['/land_and_sea/continents', 'How much land and How big are the continents'],
    ['/land_and_sea/coastline', 'Coastline'],
    ['/hills_and_mountains', 'Hills and mountains'],
    ['/biomes/size', "How big are the biomes (use the biome size of Minecraft's land)"],
    ['/biomes/sea_biomes', "Sea biomes (Minecraft's land always has its oceans)"],
    ['/underground', 'Underground'],
    ['/surface', 'The rock'],
    ['/height', 'World height'],
    ['/caves', "Caves only's settings"],
    ['/more/base', 'The base height'],
    ['/more/scale', 'The slope'],
    ['/more/continents_rise', 'How far the continents rise'],
    ['/more/noises', 'The noises'],
    ['/more/detail', 'The detail'],
    ['/more/valley_depth', 'The valley depth'],
    ['/more/cave_scale', 'The cave size'],
    ['/more/river_width', 'The river width'],
    ['/more/snow_line', 'The snow line'],
  ],
  caves: [
    ['/land_and_sea', 'Land and sea'],
    ['/hills_and_mountains', 'Hills and mountains'],
    ['/biomes/size', 'How big are the biomes'],
    ['/biomes/warmer', 'Warmer or colder'],
    ['/biomes/wetter', 'Wetter or drier'],
    ['/biomes/sea_biomes', 'Sea biomes'],
    ['/underground', 'Underground'],
    ['/height', 'World height'],
    ['/minecraft', "Minecraft's land's settings"],
    ['/lands', 'Land kinds of my own'],
  ],
  empty: [
    ['/land_and_sea', 'Land and sea'],
    ['/hills_and_mountains', 'Hills and mountains'],
    ['/biomes/size', 'How big are the biomes'],
    ['/biomes/warmer', 'Warmer or colder'],
    ['/biomes/wetter', 'Wetter or drier'],
    ['/biomes/sea_biomes', 'Sea biomes'],
    ['/underground', 'Underground'],
    ['/surface', 'The rock'],
    ['/height', 'World height'],
    ['/minecraft', "Minecraft's land's settings"],
    ['/caves', "Caves only's settings"],
    ['/lands', 'Land kinds of my own'],
  ],
  msm: [
    ['/minecraft', "Minecraft's land's settings"],
    ['/caves', "Caves only's settings"],
  ],
};

const LAND_NAMES: Readonly<Record<string, string>> = {
  msm: 'MCSuperMods land',
  minecraft: "Minecraft's land",
  caves: 'Caves only',
  empty: 'Empty',
};

/** The value at a JSON pointer of `data`, or undefined. */
function at(data: Json, pointer: string): Json | undefined {
  let value: Json | undefined = data;
  for (const key of pointer.split('/').slice(1)) {
    if (!isRecord(value)) return undefined;
    value = value[key];
  }
  return value;
}

/** Whether a control at `value` is set: present, and for a group, with something in it. */
const isSet = (value: Json | undefined): boolean =>
  value !== undefined &&
  value !== null &&
  !(isRecord(value) && Object.keys(value).length === 0) &&
  !(Array.isArray(value) && value.length === 0);

/** The checks of one world design the schema cannot make. */
function worldDesignProblems(element: Element, target: TargetFacts): Problem[] {
  const problems: Problem[] = [];
  const elementId = element.id;
  const elementKind = element.kind;
  const report = (
    severity: Problem['severity'],
    code: string,
    path: string,
    message: string,
  ): void => {
    problems.push({ severity, code, elementId, elementKind, path, message });
  };
  if (!isRecord(element.data)) return problems;
  const design = element.data as unknown as WorldDesignData;
  const designer = target.worldgen.designer;
  if (designer === undefined) {
    report(
      'error',
      'worldgen.design-no-designer',
      '',
      'This Minecraft version offers no World designer, so this World Type cannot be made for it. Pick another version.',
    );
    return problems;
  }
  const land = typeof design.land === 'string' ? design.land : 'msm';

  // Land kinds of my own: ids, structures.
  const lands = Array.isArray(design.lands) ? design.lands : [];
  const landIds = new Set<string>();
  lands.forEach((own, i) => {
    if (typeof own?.id !== 'string') return;
    if (!LAND_ID.test(own.id)) {
      report(
        'error',
        'worldgen.design-land-id',
        `/lands/${i}/id`,
        `The land kind id "${own.id}" may hold only lower case letters, digits and _.`,
      );
    } else if (landIds.has(own.id)) {
      report(
        'error',
        'worldgen.design-land-id',
        `/lands/${i}/id`,
        `Two land kinds have the id "${own.id}". Give each its own.`,
      );
    }
    landIds.add(own.id);
    const known = new Set(designer.structures.map((entry) => entry.id));
    (own.structures ?? []).forEach((structure, j) => {
      if (!known.has(structure)) {
        report(
          'error',
          'worldgen.design-structure',
          `/lands/${i}/structures/${j}`,
          `"${structure}" is not a structure a land kind can have on this Minecraft version.`,
        );
      }
    });
  });

  // Biomes: each entry names one of a biome and a land; something to show; shares.
  const likeMinecraft = land === 'minecraft' && design.minecraft?.like_minecraft === true;
  const entries = Array.isArray(design.biomes?.list) ? design.biomes.list : [];
  let usable = 0;
  entries.forEach((entry, i) => {
    const hasBiome = typeof entry?.biome === 'string';
    const hasLand = typeof entry?.land === 'string';
    if (hasBiome === hasLand) {
      report(
        'error',
        'worldgen.design-biome-entry',
        `/biomes/list/${i}`,
        hasBiome
          ? 'This biome names both a vanilla biome and a land kind of my own. Keep one.'
          : 'This biome names neither a vanilla biome nor a land kind of my own.',
      );
    } else if (hasLand && !landIds.has(entry.land as string)) {
      report(
        'error',
        'worldgen.design-biome-entry',
        `/biomes/list/${i}/land`,
        `There is no land kind "${entry.land}" in this design's land kinds of my own.`,
      );
    } else {
      usable += 1;
    }
  });
  if (!likeMinecraft && usable === 0) {
    report(
      'error',
      'worldgen.design-no-biome',
      '/biomes/list',
      'This World Type has no biome. Add at least one (until then it is all plains).',
    );
  }
  if (!likeMinecraft && design.biomes?.layout === 'mix' && usable > 0) {
    const total = entries.reduce(
      (sum, entry) => sum + (typeof entry?.share === 'number' && entry.share > 0 ? entry.share : 0),
      0,
    );
    if (total === 0) {
      report(
        'info',
        'worldgen.design-shares',
        '/biomes/list',
        'Every biome has a share of 0, so each gets the same share.',
      );
    } else if (Math.abs(total - 100) > 0.05) {
      report(
        'info',
        'worldgen.design-shares',
        '/biomes/list',
        `The shares add up to ${Math.round(total * 10) / 10} %, so they are scaled to make 100 %.`,
      );
    }
  }

  // Height and sea level.
  const minY = design.height?.min_y ?? (land === 'caves' ? 0 : OVERWORLD_MIN_Y);
  const height = design.height?.height ?? OVERWORLD_HEIGHT;
  const bounds = target.worldgen.dimensionHeight;
  if (land === 'msm' && design.height !== undefined && bounds !== undefined) {
    const top = minY + height - 1;
    if (minY % bounds.step !== 0 || height % bounds.step !== 0) {
      report(
        'error',
        'worldgen.design-height',
        '/height',
        `The lowest block and the height must each be a whole multiple of ${bounds.step}.`,
      );
    } else if (minY < bounds.minY || top > bounds.maxY || height < bounds.step) {
      report(
        'error',
        'worldgen.design-height',
        '/height',
        `This Minecraft version allows worlds from y ${bounds.minY} to y ${bounds.maxY}; this one runs from y ${minY} to y ${top}.`,
      );
    }
  }
  const seaLevel = design.land_and_sea?.sea_level;
  if ((land === 'msm' || land === 'minecraft') && typeof seaLevel === 'number') {
    const floor = land === 'msm' ? minY : OVERWORLD_MIN_Y;
    if (seaLevel <= floor) {
      report(
        'error',
        'worldgen.design-sea-level',
        '/land_and_sea/sea_level',
        `The sea level ${seaLevel} is not above the world's lowest block (y ${floor}). Raise it or lower the world.`,
      );
    }
  }

  if (land === 'msm') {
    // Mountains above the base.
    const top = design.hills_and_mountains?.mountain_top;
    const base = design.more?.base ?? seaLevel ?? DEFAULT_SEA_LEVEL;
    if (typeof top === 'number' && top <= base) {
      report(
        'warning',
        'worldgen.design-mountain-top',
        '/hills_and_mountains/mountain_top',
        `The mountains' top (${top}) is not above the land's base height (${base}), so the mountains sink into the ground. Raise it.`,
      );
    }
    // Peaks that may reach the build limit (B1030 S28: on the overworld's height, a top above
    // 200 with much land reached y 319 at one seed of three).
    const continentsLand = design.land_and_sea?.continents?.how_much_land;
    if (
      typeof top === 'number' &&
      typeof continentsLand === 'number' &&
      continentsLand >= PEAKS_LAND &&
      top > minY + height - 1 - PEAKS_ROOM
    ) {
      report(
        'warning',
        'worldgen.design-peaks-limit',
        '/hills_and_mountains/mountain_top',
        `With this much land, mountains ${top} blocks tall may reach the top of the world (y ${minY + height - 1}) and be cut flat there. Lower How tall are the mountains or How much land.`,
      );
    }
    // The spawn's climate range must hold land.
    const continents = design.land_and_sea?.continents;
    if (continents !== undefined && typeof continents.how_much_land === 'number') {
      const shore = -continents.how_much_land;
      if (1 - climateShare(shore + 0.1) < 0.001) {
        report(
          'warning',
          'worldgen.design-spawn-no-land',
          '/land_and_sea/continents/how_much_land',
          'There is almost no land far enough from the sea for players to start on, so they may start in the sea. Give the world more land.',
        );
      }
    }
  }

  problems.push(...netherAndEndProblems(element, design, designer));

  // Controls the kind of land leaves alone.
  for (const [pointer, name] of HIDDEN_CONTROLS[land] ?? []) {
    if (isSet(at(element.data, pointer))) {
      report(
        'warning',
        'worldgen.design-control-ignored',
        pointer,
        `${LAND_NAMES[land] ?? land} does not honour ${name}; it is left out of the World Type.`,
      );
    }
  }
  return problems;
}

/**
 * Peaks may reach the build limit (B1030 S28) when How much land is at least this and the top of
 * the mountains is within {@link PEAKS_ROOM} blocks of the world's top block.
 */
const PEAKS_LAND = 0.25;
const PEAKS_ROOM = 119;

/** The fields of a Nether each kind reads, and their plain names. */
const NETHER_FIELDS: readonly (readonly [string, string])[] = [
  ['biomes', 'its biomes'],
  ['open', 'How open'],
  ['lava_sea', 'The lava sea'],
  ['roof', 'The roof'],
  ['rock', 'The rock'],
  ['biome_size', 'How big are the biomes'],
];
const NETHER_READS: Readonly<Record<string, readonly string[]>> = {
  minecraft: [],
  minecraft_biomes: ['biomes'],
  msm: ['biomes', 'open', 'lava_sea', 'roof', 'rock', 'biome_size'],
};
const NETHER_NAMES: Readonly<Record<string, string>> = {
  minecraft: "Minecraft's Nether",
  minecraft_biomes: "Minecraft's Nether with my own biomes",
  msm: 'MCSuperMods Nether',
};
const END_FIELDS: readonly (readonly [string, string])[] = [
  ['outer_islands', 'How much outer island land'],
  ['outer_biomes', 'The outer biomes'],
];

/** The checks of a design's Nether and End (ADR 0139 D16, D17; B1034). */
function netherAndEndProblems(
  element: Element,
  design: WorldDesignData,
  designer: NonNullable<TargetFacts['worldgen']['designer']>,
): Problem[] {
  const problems: Problem[] = [];
  const report = (
    severity: Problem['severity'],
    code: string,
    path: string,
    message: string,
  ): void => {
    problems.push({
      severity,
      code,
      elementId: element.id,
      elementKind: element.kind,
      path,
      message,
    });
  };
  /** A biome list's checks: each from `known` once, the shares, something usable. */
  const checkList = (
    biomes: WorldDesignDimensionBiomes | undefined,
    path: string,
    known: ReadonlySet<string>,
    code: string,
    what: string,
    extra?: (biome: string, at: string) => boolean,
  ): number => {
    const list = Array.isArray(biomes?.list) ? biomes.list : [];
    const seen = new Set<string>();
    let usable = 0;
    list.forEach((entry, i) => {
      const biome = entry?.biome;
      if (typeof biome !== 'string') return;
      const at = `${path}/list/${i}/biome`;
      if (extra?.(biome, at) === true) return;
      if (!known.has(biome)) {
        report('error', code, at, `"${biome}" is not ${what}.`);
      } else if (seen.has(biome)) {
        report('error', code, at, `"${biome}" is listed twice. Keep it once.`);
      } else {
        usable += 1;
      }
      seen.add(biome);
    });
    if (biomes?.layout === 'mix' && usable > 1) {
      const total = list.reduce(
        (sum, entry) =>
          sum + (typeof entry?.share === 'number' && entry.share > 0 ? entry.share : 0),
        0,
      );
      if (total === 0) {
        report(
          'info',
          'worldgen.design-shares',
          `${path}/list`,
          'Every biome has a share of 0, so each gets the same share.',
        );
      } else if (Math.abs(total - 100) > 0.05) {
        report(
          'info',
          'worldgen.design-shares',
          `${path}/list`,
          `The shares add up to ${Math.round(total * 10) / 10} %, so they are scaled to make 100 %.`,
        );
      }
    }
    return usable;
  };

  const nether = design.nether;
  if (isRecord(nether as unknown as Json) && typeof nether?.kind === 'string') {
    const kind = nether.kind;
    const reads = NETHER_READS[kind] ?? [];
    for (const [field, name] of NETHER_FIELDS) {
      if (!reads.includes(field) && isSet((nether as unknown as Record<string, Json>)[field])) {
        report(
          'warning',
          'worldgen.design-control-ignored',
          `/nether/${field}`,
          `${NETHER_NAMES[kind] ?? kind} does not honour ${name}; it is left out of the World Type.`,
        );
      }
    }
    if (kind === 'minecraft_biomes' || kind === 'msm') {
      const facts = designer.nether;
      if (facts === undefined) {
        report(
          'error',
          'worldgen.design-no-nether',
          '/nether/kind',
          "This Minecraft version offers no Nether of a design's own, so the World Type keeps Minecraft's Nether.",
        );
      } else {
        const names = facts.biomes.map((biome) => biome.name.toLowerCase()).join(', ');
        const usable = checkList(
          nether.biomes,
          '/nether/biomes',
          new Set(facts.biomes.map((biome) => biome.id)),
          'worldgen.design-nether-biome',
          `one of the Nether's biomes (${names})`,
        );
        if (usable === 0) {
          report(
            'error',
            'worldgen.design-nether-no-biome',
            '/nether/biomes',
            'This Nether has no biome. Add at least one (until then it has all five, in equal shares).',
          );
        }
      }
      if (kind === 'msm') {
        const roof = nether.roof;
        if (typeof roof === 'number' && roof % 16 !== 0) {
          report(
            'error',
            'worldgen.design-nether-roof',
            '/nether/roof',
            `The roof (${roof}) must be a whole multiple of 16, from ${WORLD_DESIGN_RANGES.netherRoof.min} to ${WORLD_DESIGN_RANGES.netherRoof.max}.`,
          );
        }
        const rock = nether.rock;
        if (typeof rock === 'string' && !isSolidBlockId(rock)) {
          report(
            'error',
            'worldgen.design-nether-rock',
            '/nether/rock',
            `"${rock}" is not a solid block, so the Nether cannot be made of it. Pick a solid block such as netherrack, blackstone or basalt.`,
          );
        }
      }
    }
  }

  const end = design.end;
  if (isRecord(end as unknown as Json) && typeof end?.kind === 'string') {
    if (end.kind !== 'own') {
      for (const [field, name] of END_FIELDS) {
        if (isSet((end as unknown as Record<string, Json>)[field])) {
          report(
            'warning',
            'worldgen.design-control-ignored',
            `/end/${field}`,
            `Minecraft's End does not honour ${name}; it is left out of the World Type.`,
          );
        }
      }
    } else {
      const facts = designer.end;
      if (facts === undefined) {
        report(
          'error',
          'worldgen.design-no-end',
          '/end/kind',
          "This Minecraft version offers no End of a design's own, so the World Type keeps Minecraft's End.",
        );
      } else {
        const names = facts.outerBiomes.map((biome) => biome.name.toLowerCase()).join(', ');
        checkList(
          end.outer_biomes,
          '/end/outer_biomes',
          new Set(facts.outerBiomes.map((biome) => biome.id)),
          'worldgen.design-end-biome',
          `one of the outer End biomes (${names})`,
          (biome, at) => {
            if (biome !== facts.middleBiome) return false;
            report(
              'error',
              'worldgen.design-end-middle',
              at,
              'The middle island keeps its own biome whatever the outer biomes are; it cannot be an outer biome. Pick one of the four outer biomes.',
            );
            return true;
          },
        );
      }
    }
  }
  return problems;
}

/**
 * The world designs' checks, and the feature order of their land kinds of my own joined with the
 * project's biomes and vanilla's order (the game's "Feature order cycle"), reported on the design.
 */
export function worldDesigns(elements: readonly Element[], target: TargetFacts): Problem[] {
  const designs = ofKind(elements, WORLD_DESIGN_KIND_ID);
  const problems = designs.flatMap((design) => worldDesignProblems(design, target));
  const designer = target.worldgen.designer;
  if (designer === undefined) return problems;
  const owners = new Map<string, { design: string; kind: string; index: number }>();
  const synthesised: Element[] = [];
  for (const element of designs) {
    if (!isRecord(element.data)) continue;
    const design = element.data as unknown as WorldDesignData;
    if (design.land !== 'msm' && design.land !== 'minecraft') continue;
    let ctx: ReturnType<typeof designContext>;
    try {
      ctx = designContext(element.id, design, target, designer);
    } catch {
      continue;
    }
    const lands = Array.isArray(design.lands) ? design.lands : [];
    for (const biome of landBiomes(ctx)) {
      const index = lands.findIndex((own) => ctx.own(own.id) === biome.id);
      owners.set(biome.id, { design: element.id, kind: element.kind, index });
      synthesised.push({ id: biome.id, kind: BIOME, data: biome.data } as Element);
    }
  }
  if (synthesised.length === 0) return problems;
  const found = featureOrder(
    [...ofKind(elements, BIOME), ...synthesised],
    target.worldgen.featureSteps,
    target.worldgen.vanillaFeatureOrder,
  );
  for (const problem of found) {
    if (problem.code === 'worldgen.feature-step-differs') continue;
    const owner = problem.elementId === undefined ? undefined : owners.get(problem.elementId);
    if (owner === undefined) continue;
    problems.push({
      severity: problem.code === 'worldgen.feature-order' ? 'error' : 'warning',
      code: 'worldgen.design-feature-order',
      elementId: owner.design as ResourceLocation,
      elementKind: owner.kind,
      path: `/lands/${owner.index}`,
      message: `The land kind "${problem.elementId}": ${problem.message}`,
    });
  }
  return problems;
}
