/**
 * `msm:building` (ADR 0145 D2, as amended by A2 and A3): a copied building, a list of pieces
 * (ordinary structure templates of at most 32 blocks an axis) at their places in the building's
 * box, with the block that lands on the chosen spot. It lowers to data pack functions only
 * (`build/<path>` and its parts and turns), so a building is placed with `/function` from a
 * vanilla data pack, a Map, the Fabric mod or a Paper plugin.
 *
 * Everything behind the kind (the lowering, the checks, the entry counts and the building-level
 * exports, `../building`) loads by `import()` the first time a project has a building,
 * so the app's first paint carries only this door. A host with a synchronous use awaits
 * {@link loadBuilding} first and then reads {@link buildingIfLoaded}.
 */
import type { Element, ElementKind, ProjectExpander } from '@msm/plugin-api';
import { lowerBedrock } from '../bedrock-hook';

/** Everything of a building that loads on demand. */
export type BuildingModule = typeof import('../building');

/** The kind id. */
export const BUILDING_KIND = 'msm:building';

/** The kind of a building's pieces (declared in `./structure-template`, which this door stays clear of). */
const PIECE_KIND = 'minecraft:structure_template';

/** True when the project has a building: the building module loads only then. */
export const hasBuilding = (elements: readonly Element[]): boolean =>
  elements.some((element) => element.kind === BUILDING_KIND);

let loaded: BuildingModule | undefined;
let loading: Promise<BuildingModule> | undefined;

/**
 * Loads the building module (once; later calls share the same promise).
 *
 * @returns The module with the synchronous lowering, checks and ids.
 */
export function loadBuilding(): Promise<BuildingModule> {
  loading ??= import('../building').then((module) => {
    loaded = module;
    return module;
  });
  return loading;
}

/** The building module when {@link loadBuilding} has finished, else `undefined`. */
export function buildingIfLoaded(): BuildingModule | undefined {
  return loaded;
}

/**
 * The building kind: folder `building`, no registry (its pieces are the structures), the
 * `live_view` preview (the whole building in block colours). `generated_entries` is written by
 * the plugin's expander on the lowered copy and never shown.
 */
export const buildingKind: ElementKind = {
  id: BUILDING_KIND,
  schema: BUILDING_KIND,
  folder: 'building',
  previewKind: 'live_view',
  hiddenPaths: ['/generated_entries'],
  defaultData: { size: [1, 1, 1], origin: [0, 0, 0], pieces: [] },
  lowerBedrock,
  bedrockSupport: 'partial',
  lower: (element, target) =>
    loadBuilding().then((module) => module.lowerBuilding(element, target)),
};

/**
 * The entry counts (`msm.structures.building-entries`): a building's lowering sees only the
 * building, so this writes the number of template entries of each piece on the building's lowered
 * copy as `generated_entries`, and the parts are cut by it. A project without a building costs
 * nothing and answers at once.
 */
export const buildingEntriesExpander: ProjectExpander = {
  id: 'msm.structures.building-entries',
  kinds: [BUILDING_KIND, PIECE_KIND],
  expand: (input) =>
    hasBuilding(input.elements)
      ? loadBuilding().then((module) => module.buildingEntryPatches(input))
      : { patches: [], problems: [] },
};
