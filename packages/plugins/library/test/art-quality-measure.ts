/**
 * The measurements of the picture quality report (ADR 0140 D9, D11; B941), shared by the
 * golden test (`art-quality.test.ts`) and the report tool (`tools/art-quality/`): which pictures
 * are measured (Blockloom only: MSM's own Classic drawer is being removed, so B941 measures none
 * of it), how each is drawn, the checks of `art/quality/` folded over four theme colours
 * and seeds 0 to 3, the goldens' and thresholds' file shapes and the comparisons against them.
 * Every picture is drawn by the vendored `@blockloom/core` (through MSM's adapter for the
 * recipes); no Minecraft file is read (ADR 0092 D12). Pure apart from the time it takes.
 *
 * @packageDocumentation
 */

import {
  type Face,
  type Finish,
  type GenerateOptions,
  generate,
  listMaterials,
  type PromptColor,
} from '@blockloom/core';
import { blockloomShapeKind, keepsFixedGreys } from '../src/art/blockloom/shapes';
import {
  BLOCKLOOM_ENGINE_VERSION,
  BLOCKLOOM_RECIPE_IDS,
  blockloomDrawing,
  blockloomDrawsFace,
  blockloomOptions,
  colourTint,
} from '../src/art/blockloom/style';
import type { ArtRecipeId, ArtRecipeInfo } from '../src/art/info';
import {
  coherenceCheck,
  measureFace,
  type QualityImage,
  tintCheck,
} from '../src/art/quality/index';
import { artSkinPixels } from '../src/art/skin';
import { ART_RECIPE_INFO } from '../src/art/table';
import type { Rgb } from '../src/assets/png';
import { MOB_PRESET_NAMES, presetSkinLayout } from '../src/content/mob-presets';

/** A theme colour of the report: the existing contact sheet's four (Ruby, Frost, Moss, Amber). */
export interface QualityColour {
  readonly name: string;
  readonly rgb: Rgb;
}

/** The four theme colours every picture is drawn in. */
export const QUALITY_COLOURS: readonly QualityColour[] = Object.freeze([
  { name: 'Ruby', rgb: [0xc4, 0x1c, 0x34] },
  { name: 'Frost', rgb: [0x8f, 0xd3, 0xff] },
  { name: 'Moss', rgb: [0x4c, 0x8a, 0x2c] },
  { name: 'Amber', rgb: [0xde, 0x94, 0x20] },
]);

/** The seeds every picture is drawn with (MSM's seeds; Blockloom's are one more). */
export const QUALITY_SEEDS: readonly number[] = Object.freeze([0, 1, 2, 3]);

/** Blockloom's finishes, roughest first. */
export const QUALITY_FINISHES: readonly Finish[] = Object.freeze(['rugged', 'balanced', 'smooth']);

/** What a measured picture is: one of MSM's Blockloom recipes, or a core material. */
export type QualityEngine = 'blockloom' | 'material';

/**
 * The families of MSM's block recipes (ADR 0140 D3's: stone, earth, wood, ore, leaves and
 * plants, other) and, since core 1.17.0 (B950), one family for each kind of shape Blockloom
 * draws: items, plant sprites, worn layers (`worn`), masks, the effect icon and particles; since
 * B955 mob skins (`skin`), painted on each preset model. The core's materials keep the core's own
 * groups.
 */
export type RecipeFamily =
  | 'stone'
  | 'earth'
  | 'wood'
  | 'ore'
  | 'plants'
  | 'other'
  | 'item'
  | 'plant'
  | 'worn'
  | 'mask'
  | 'icon'
  | 'particle'
  | 'skin';

const FAMILY_OF_RECIPE: Readonly<Partial<Record<ArtRecipeId, RecipeFamily>>> = Object.freeze({
  plain: 'stone',
  stone: 'stone',
  cobblestone: 'stone',
  polished_stone: 'stone',
  bricks: 'stone',
  pillar_side: 'stone',
  pillar_top: 'stone',
  block_front: 'stone',
  ore: 'ore',
  deepslate_ore: 'ore',
  block: 'other',
  portal: 'other',
  portal_frame: 'other',
  dirt: 'earth',
  grass_top: 'earth',
  grass_side: 'earth',
  sand: 'earth',
  gravel: 'earth',
  planks: 'wood',
  bark: 'wood',
  log_top: 'wood',
  stripped_log: 'wood',
  stripped_log_top: 'wood',
  door_top: 'wood',
  door_bottom: 'wood',
  trapdoor: 'wood',
  leaves: 'plants',
});

/** The family of each kind of shape (B950): a skin is a worn layer. */
const FAMILY_OF_SHAPE: Readonly<Record<string, RecipeFamily>> = Object.freeze({
  item: 'item',
  plant: 'plant',
  skin: 'worn',
  mask: 'mask',
  icon: 'icon',
  particle: 'particle',
});

/** The family of one of MSM's Blockloom recipes (`other` for any face added later). */
export function recipeFamily(recipe: string): RecipeFamily {
  const shape = blockloomShapeKind(recipe);
  if (shape !== undefined) return FAMILY_OF_SHAPE[shape] ?? 'other';
  return FAMILY_OF_RECIPE[recipe as ArtRecipeId] ?? 'other';
}

/** The tops measured against their sides (top and side coherence), by MSM recipe. */
const SIDE_OF_TOP: Readonly<Partial<Record<ArtRecipeId, ArtRecipeId>>> = Object.freeze({
  grass_top: 'grass_side',
  log_top: 'bark',
  pillar_top: 'pillar_side',
  stripped_log_top: 'stripped_log',
});

/**
 * Which directions the seam check reads: both for a tiling face, only side by side for a side
 * with a top edge (a grass side), none for a picture that does not tile.
 */
export type SeamDirections = 'both' | 'horizontal' | 'none';

/** One measured picture: a recipe or a material's face and finish, in every colour and seed. */
export interface QualityCase {
  /** `blockloom/<recipe>` or `material/<id>/<face>/<finish>`. */
  readonly id: string;
  readonly engine: QualityEngine;
  /** The threshold group: `<engine>:<family>` (`material:<core group>` for materials). */
  readonly group: string;
  /** The MSM recipe or the core material. */
  readonly subject: string;
  /** Short words for the sheets and the report. */
  readonly label: string;
  readonly seam: SeamDirections;
  /** The case drawn as the side of this top, for top and side coherence. */
  readonly side?: string;
  /** How many colours: the four theme colours, and for materials their own colours first. */
  readonly colours: readonly (QualityColour | undefined)[];
  /**
   * Whether a colour asks for a tint to be measured against (MSM passes one), for the colour at
   * that index; `undefined` (a material's own colours) never does.
   */
  readonly tinted: (colour: QualityColour) => boolean;
  /** Draws the picture in `colour` (`undefined`: the material's own) with `seed`. */
  readonly draw: (colour: QualityColour | undefined, seed: number) => QualityImage;
}

/** The checks of the report as numbers: each the worst over the case's colours and seeds. */
export interface QualityMetricInfo {
  readonly id: QualityMetric;
  /** The check of ADR 0140 D10 it belongs to. */
  readonly check: string;
  /** What the number is, in words. */
  readonly label: string;
  /** Which way is better: a threshold is a floor for `higher`, a ceiling for `lower`. */
  readonly better: 'higher' | 'lower';
}

/** The metric ids. */
export type QualityMetric =
  | 'colours.fewest'
  | 'colours.most'
  | 'values.levels'
  | 'values.gap'
  | 'values.spread'
  | 'seam.score'
  | 'speckle.share'
  | 'coherence.distance'
  | 'coherence.overlap'
  | 'tint.error';

/** Every metric, in the report's order. */
export const QUALITY_METRICS: readonly QualityMetricInfo[] = Object.freeze([
  {
    id: 'colours.fewest',
    check: 'colour count',
    label: 'fewest distinct colours',
    better: 'higher',
  },
  { id: 'colours.most', check: 'colour count', label: 'most distinct colours', better: 'lower' },
  {
    id: 'values.levels',
    check: 'value range and ramp',
    label: 'fewest lightness levels',
    better: 'higher',
  },
  {
    id: 'values.gap',
    check: 'value range and ramp',
    label: 'largest gap between lightness levels (OKLab L)',
    better: 'lower',
  },
  {
    id: 'values.spread',
    check: 'value range and ramp',
    label: 'narrowest darkest-to-lightest spread (OKLab L)',
    better: 'higher',
  },
  {
    id: 'seam.score',
    check: 'seam score',
    label: 'worst seam score (1 seamless)',
    better: 'higher',
  },
  {
    id: 'speckle.share',
    check: 'speckle',
    label: 'largest share of speckled pixels',
    better: 'lower',
  },
  {
    id: 'coherence.distance',
    check: 'top and side coherence',
    label: 'largest OKLab distance between top and side means',
    better: 'lower',
  },
  {
    id: 'coherence.overlap',
    check: 'top and side coherence',
    label: 'smallest lightness histogram overlap of top and side',
    better: 'higher',
  },
  {
    id: 'tint.error',
    check: 'tint fidelity',
    label: 'largest hue error from the colour asked (degrees)',
    better: 'lower',
  },
]);

const METRIC_INFO: ReadonlyMap<QualityMetric, QualityMetricInfo> = new Map(
  QUALITY_METRICS.map((info) => [info.id, info]),
);

/** The info of a metric. */
export function metricInfo(id: QualityMetric): QualityMetricInfo {
  const info = METRIC_INFO.get(id);
  if (info === undefined) throw new Error(`Unknown quality metric ${id}.`);
  return info;
}

/** The measured numbers of one case (a metric the case does not have is left out). */
export type QualityNumbers = Partial<Record<QualityMetric, number>>;

/** One case in `metrics.json`. */
export interface MeasuredCase {
  readonly group: string;
  readonly metrics: QualityNumbers;
}

/** The goldens: `packages/plugins/library/test/fixtures/art-quality/metrics.json`. */
export interface QualityMetricsFile {
  readonly version: 1;
  /** The vendored core's engine version the numbers were measured on. */
  readonly engineVersion: string;
  readonly colours: readonly string[];
  readonly seeds: readonly number[];
  readonly cases: Readonly<Record<string, MeasuredCase>>;
}

/**
 * The thresholds: `packages/plugins/library/test/fixtures/art-quality/thresholds.json`. A bound
 * is a floor for a metric where higher is better and a ceiling where lower is better.
 */
export interface QualityThresholdsFile {
  readonly version: 1;
  /** Per group, per metric: the bound. */
  readonly groups: Readonly<Record<string, QualityNumbers>>;
  /** How far a case may get worse than its golden before the test fails. */
  readonly tolerance: QualityNumbers;
  /**
   * Cases judged bad on the sheet and allowed past a bound until the named brief fixes them:
   * per case, per metric, the reason.
   */
  readonly waivers: Readonly<Record<string, Readonly<Partial<Record<QualityMetric, string>>>>>;
}

export type { QualityImage };

const rgbaImage = (width: number, height: number, data: ArrayLike<number>): QualityImage => ({
  width,
  height,
  data,
});

function seamOf(info: ArtRecipeInfo): SeamDirections {
  if (info.tiles) return 'both';
  return info.id === 'grass_side' ? 'horizontal' : 'none';
}

function blockloomCases(): QualityCase[] {
  return BLOCKLOOM_RECIPE_IDS.map((recipe) => {
    const info = ART_RECIPE_INFO.find((entry) => entry.id === recipe);
    if (info === undefined) throw new Error(`No recipe info for ${recipe}.`);
    const side = SIDE_OF_TOP[recipe];
    return {
      id: `blockloom/${recipe}`,
      engine: 'blockloom',
      group: `blockloom:${recipeFamily(recipe)}`,
      subject: recipe,
      label: recipe,
      seam: seamOf(info),
      ...(side === undefined ? {} : { side: `blockloom/${side}` }),
      colours: QUALITY_COLOURS,
      // Measured where MSM passes Blockloom a tint: not for an ore (the colour picks the ore)
      // nor for a grass side (its dirt stays brown, B945; the side is measured against its top
      // instead). A shape is drawn in the colour asked, but for the masks of fixed greys (the
      // banner, shield and trims, B950).
      tinted: (colour) => {
        if (recipe === 'grass_side') return false;
        if (!blockloomDrawsFace(recipe)) return !keepsFixedGreys(recipe);
        const options = blockloomOptions({ recipe, colour: colour.rgb });
        const asked = options?.recipe;
        return typeof asked === 'object' && 'promptColor' in asked;
      },
      draw: (colour, seed) => {
        const drawn = blockloomDrawing({
          recipe,
          colour: (colour ?? QUALITY_COLOURS[0])?.rgb ?? [0, 0, 0],
          seed,
        });
        if (drawn === undefined) throw new Error(`Blockloom does not draw ${recipe}.`);
        // The first frame of a particle; every other drawing is one frame.
        return rgbaImage(
          drawn.width,
          drawn.height,
          drawn.data.subarray(0, drawn.width * drawn.height * 4),
        );
      },
    };
  });
}

/**
 * The mob skins (B955): Blockloom's coat on each preset model of the mob flows (the biped is the
 * core's `humanoid` layout), in the four theme colours, its texture size and boxes. Case id
 * `skin/<preset>`, subject `mob_skin`, group `blockloom:skin`.
 */
function skinCases(): QualityCase[] {
  return MOB_PRESET_NAMES.map((preset) => {
    const layout = presetSkinLayout(preset);
    return {
      id: `skin/${preset}`,
      engine: 'blockloom',
      group: 'blockloom:skin',
      subject: 'mob_skin',
      label: `skin ${preset}`,
      seam: 'none',
      colours: QUALITY_COLOURS,
      tinted: () => true,
      draw: (colour, seed) => {
        const drawn = artSkinPixels({
          colour: (colour ?? QUALITY_COLOURS[0])?.rgb ?? [0, 0, 0],
          seed,
          layout,
        });
        return rgbaImage(drawn.width, drawn.height, drawn.data);
      },
    };
  });
}

/** The options a core material is drawn with: MSM's seed `s` is the core's `s + 1`. */
export function materialOptions(
  material: string,
  face: Face,
  finish: Finish,
  colour: QualityColour | undefined,
  seed: number,
): GenerateOptions {
  const promptColor: PromptColor | undefined =
    colour === undefined ? undefined : colourTint(colour.rgb, material);
  return {
    seed: seed + 1,
    size: 16,
    face,
    finish,
    recipe: { materialId: material, ...(promptColor === undefined ? {} : { promptColor }) },
  };
}

function materialCases(): QualityCase[] {
  const out: QualityCase[] = [];
  const colours: readonly (QualityColour | undefined)[] = [undefined, ...QUALITY_COLOURS];
  for (const material of listMaterials()) {
    for (const face of ['side', 'top'] as const) {
      for (const finish of QUALITY_FINISHES) {
        out.push({
          id: `material/${material.id}/${face}/${finish}`,
          engine: 'material',
          group: `material:${material.group.toLowerCase()}`,
          subject: material.id,
          label: `${material.id} ${face} ${finish}`,
          seam: material.id === 'grass_block' && face === 'side' ? 'horizontal' : 'both',
          ...(face === 'top' ? { side: `material/${material.id}/side/${finish}` } : {}),
          colours,
          tinted: (colour) => colourTint(colour.rgb, material.id) !== undefined,
          draw: (colour, seed) => {
            const drawn = generate(materialOptions(material.id, face, finish, colour, seed));
            return rgbaImage(drawn.width, drawn.height, drawn.rgba);
          },
        });
      }
    }
  }
  return out;
}

/** Which cases to measure: every case, or one recipe's or material's. */
export interface QualitySelection {
  /** An MSM recipe id or a core material id. */
  readonly recipe?: string | undefined;
}

/** Every case of the report: Blockloom's recipes, the mob skins (B955), then the materials. */
export function qualityCases(selection: QualitySelection = {}): QualityCase[] {
  const all = [...blockloomCases(), ...skinCases(), ...materialCases()];
  return selection.recipe === undefined
    ? all
    : all.filter((entry) => entry.subject === selection.recipe);
}

const round = (value: number): number => Math.round(value * 10_000) / 10_000;

/** Draws each case once per colour and seed, remembering the pictures for the sides. */
export class QualityDrawings {
  readonly #cases = new Map<string, QualityCase>();
  readonly #pictures = new Map<string, QualityImage>();

  constructor(cases: readonly QualityCase[]) {
    for (const entry of cases) this.#cases.set(entry.id, entry);
  }

  /** The case with `id`, from the cases given or every case (a side outside a selection). */
  case(id: string): QualityCase {
    let found = this.#cases.get(id);
    if (found === undefined) {
      found = qualityCases().find((entry) => entry.id === id);
      if (found === undefined) throw new Error(`Unknown quality case ${id}.`);
      this.#cases.set(id, found);
    }
    return found;
  }

  /** The picture of case `id` in colour `index` of its colours, with `seed`. */
  picture(id: string, index: number, seed: number): QualityImage {
    const key = `${id}|${index}|${seed}`;
    let picture = this.#pictures.get(key);
    if (picture === undefined) {
      const entry = this.case(id);
      picture = entry.draw(entry.colours[index], seed);
      this.#pictures.set(key, picture);
    }
    return picture;
  }
}

/** The numbers of one case: every check over its colours and seeds, each at its worst. */
export function measureCase(entry: QualityCase, drawings: QualityDrawings): QualityNumbers {
  const worst = new Map<QualityMetric, number>();
  const note = (metric: QualityMetric, value: number): void => {
    const before = worst.get(metric);
    const better = metricInfo(metric).better;
    if (
      before === undefined ||
      (better === 'higher' ? value < before : value > before) ||
      Number.isNaN(value)
    ) {
      worst.set(metric, value);
    }
  };
  const side = entry.side === undefined ? undefined : drawings.case(entry.side);
  entry.colours.forEach((colour, index) => {
    for (const seed of QUALITY_SEEDS) {
      const picture = drawings.picture(entry.id, index, seed);
      const face = measureFace(picture);
      note('colours.fewest', face.colours.count);
      note('colours.most', face.colours.count);
      note('values.levels', face.values.levels);
      note('values.gap', face.values.largestGap);
      note('values.spread', face.values.spread);
      if (entry.seam === 'both') note('seam.score', face.seam.score);
      else if (entry.seam === 'horizontal') note('seam.score', face.seam.horizontal);
      note('speckle.share', face.speckle.share);
      if (side !== undefined) {
        const coherence = coherenceCheck(picture, drawings.picture(side.id, index, seed));
        note('coherence.distance', coherence.meanDistance);
        note('coherence.overlap', coherence.overlap);
      }
      if (colour !== undefined && entry.tinted(colour)) {
        note('tint.error', tintCheck(picture, colour.rgb).hueError);
      }
    }
  });
  const numbers: QualityNumbers = {};
  for (const info of QUALITY_METRICS) {
    const value = worst.get(info.id);
    if (value !== undefined) numbers[info.id] = round(value);
  }
  return numbers;
}

/**
 * Measures `cases` (every case by default) into the goldens' shape; `drawings` keeps the
 * pictures for a caller that shows them afterwards (the sheets).
 */
export function measureQuality(
  cases: readonly QualityCase[] = qualityCases(),
  drawings: QualityDrawings = new QualityDrawings(cases),
): QualityMetricsFile {
  const measured: Record<string, MeasuredCase> = {};
  for (const entry of cases) {
    measured[entry.id] = { group: entry.group, metrics: measureCase(entry, drawings) };
  }
  return {
    version: 1,
    engineVersion: BLOCKLOOM_ENGINE_VERSION,
    colours: QUALITY_COLOURS.map((colour) => colour.name),
    seeds: QUALITY_SEEDS,
    cases: measured,
  };
}

/** `value` as JSON with sorted keys and two-space indents, ending in a newline. */
export function stableJson(value: unknown): string {
  const sort = (item: unknown): unknown => {
    if (Array.isArray(item)) return item.map(sort);
    if (item !== null && typeof item === 'object') {
      return Object.fromEntries(
        Object.keys(item)
          .sort()
          .map((key) => [key, sort((item as Record<string, unknown>)[key])]),
      );
    }
    return item;
  };
  return `${JSON.stringify(sort(value), null, 2)}\n`;
}

/** Whether `value` is past `bound` in the metric's worse direction. */
export function pastBound(metric: QualityMetric, value: number, bound: number): boolean {
  return metricInfo(metric).better === 'higher' ? value < bound : value > bound;
}

/** A case past its group's bound. */
export interface ThresholdFinding {
  readonly id: string;
  readonly group: string;
  readonly metric: QualityMetric;
  readonly value: number;
  readonly bound: number;
  /** The waiver's reason when the case is allowed past it. */
  readonly waiver?: string;
}

/** Every case of `metrics` past its group's bound, waived or not. */
export function thresholdFindings(
  metrics: QualityMetricsFile,
  thresholds: QualityThresholdsFile,
): ThresholdFinding[] {
  const out: ThresholdFinding[] = [];
  for (const [id, measured] of Object.entries(metrics.cases)) {
    const bounds = thresholds.groups[measured.group] ?? {};
    for (const info of QUALITY_METRICS) {
      const value = measured.metrics[info.id];
      const bound = bounds[info.id];
      if (value === undefined || bound === undefined || !pastBound(info.id, value, bound)) continue;
      const waiver = thresholds.waivers[id]?.[info.id];
      out.push({
        id,
        group: measured.group,
        metric: info.id,
        value,
        bound,
        ...(waiver === undefined ? {} : { waiver }),
      });
    }
  }
  return out;
}

/** A number that changed since the goldens. */
export interface MovedMetric {
  readonly id: string;
  readonly metric: QualityMetric;
  readonly before: number | undefined;
  readonly after: number | undefined;
  /** `better`, `worse` (within the tolerance or not) or `new` and `gone` for a missing side. */
  readonly change: 'better' | 'worse' | 'new' | 'gone';
  /** Worse by more than the tolerance. */
  readonly pastTolerance: boolean;
}

/**
 * What moved between `golden` and `measured`, over the cases in `measured` (and, when
 * `complete`, the golden cases it lacks).
 */
export function movedSinceGolden(
  golden: QualityMetricsFile,
  measured: QualityMetricsFile,
  tolerance: QualityNumbers,
  complete = true,
): MovedMetric[] {
  const out: MovedMetric[] = [];
  const ids = new Set(Object.keys(measured.cases));
  if (complete) for (const id of Object.keys(golden.cases)) ids.add(id);
  for (const id of [...ids].sort()) {
    const before = golden.cases[id]?.metrics ?? {};
    const after = measured.cases[id]?.metrics ?? {};
    for (const info of QUALITY_METRICS) {
      const a = before[info.id];
      const b = after[info.id];
      if (a === b) continue;
      if (a === undefined || b === undefined) {
        out.push({
          id,
          metric: info.id,
          before: a,
          after: b,
          change: a === undefined ? 'new' : 'gone',
          pastTolerance: true,
        });
        continue;
      }
      const worse = info.better === 'higher' ? a - b : b - a;
      out.push({
        id,
        metric: info.id,
        before: a,
        after: b,
        change: worse > 0 ? 'worse' : 'better',
        pastTolerance: worse > (tolerance[info.id] ?? 0) + 1e-9,
      });
    }
  }
  return out;
}
