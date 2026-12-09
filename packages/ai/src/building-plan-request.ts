/**
 * The request of a photo run (ADR 0145 D6 part 2, A12; brief B1124): the text MSM sends with the
 * photos when the user presses **Read my photos** in Copy a building. It holds what the system
 * prompt has no room for: when to call `propose_building_plan`, what a plan is, sizes, roofs,
 * colours, windows and doors, extras and what a plan cannot do.
 *
 * Every label, count and limit it names is a constant here, and the app's truth test
 * (`app/test/ai-prompt-truth-buildings.test.ts`) finds each one in the code: the plan's schema
 * and limits in `@msm/buildings`, the card's words in its component.
 */
import { COPY_A_BUILDING_LABELS } from './prompt/app-map';
import { BUILDING_PLAN_TOOL_NAME } from './tools/building-plan';

/**
 * The labels only the request names; Copy a building's own are `COPY_A_BUILDING_LABELS` of the
 * app map. Plain literals (as the facts below), so a bundle that never asks for the request
 * drops this file whole.
 */
export const BUILDING_PLAN_REQUEST_LABELS = {
  /** The dialog's source of a photo run (the last of `COPY_A_BUILDING_LABELS.sources`). */
  fromPhotos: 'From photos',
  /** The plan editor's button that adds the building. */
  add: 'Add to project',
  /** The tray card of a proposed plan and its button (`building-plan-card.ts`). */
  card: 'A building from your photos',
  open: 'Open in the plan editor',
} as const;

/** The plan's counts and limits the request names (`@msm/buildings/plan`'s schema). */
export const BUILDING_PLAN_REQUEST_FACTS = {
  version: 1,
  masses: 8,
  outlines: ['rectangle', 'l', 't', 'u', 'circle', 'polygon'],
  corners: 12,
  floorHeight: { usual: 4, most: 12 },
  /** The largest building: x, y, z in blocks. */
  size: [512, 384, 512],
  roofs: ['flat', 'gable', 'hip', 'shed', 'gambrel', 'mansard', 'pyramid', 'cone', 'dome', 'spire'],
  pitch: { least: 10, most: 75, usual: 40 },
  ridges: ['across', 'front_to_back'],
  overhang: [0, 3],
  windowPatterns: 6,
  windowFloors: ['all', 'ground', 'upper'],
  doors: 4,
  doorPlaces: ['centre', 'left', 'right'],
  doorWidth: [1, 2],
  doorHeight: [2, 3],
  chimneys: 4,
  sails: [4, 16],
} as const;

/** The most characters of {@link buildingPlanRequest}'s own text (ADR 0145 A12). */
export const BUILDING_PLAN_REQUEST_MAX = 2400;

let request: string | undefined;

/** Builds the text once; every label and number is a constant's. */
function requestText(): string {
  const C = COPY_A_BUILDING_LABELS;
  const L = BUILDING_PLAN_REQUEST_LABELS;
  const F = BUILDING_PLAN_REQUEST_FACTS;
  const outlines = F.outlines.slice(0, -1).join(', ');
  const OUTLINE_POLYGON = F.outlines[F.outlines.length - 1];
  const [ROOF_FLAT, ...ROOFS_BETWEEN] = F.roofs.slice(0, -1);
  const ROOF_SPIRE = F.roofs[F.roofs.length - 1];
  return `These are photos of a real building, sent by "${C.read}" in ${C.copy} ("${L.fromPhotos}"). Look at every photo and call ${BUILDING_PLAN_TOOL_NAME} once with one plan; never use create_elements for it. The plan shows as the card "${L.card}"; the user opens it in the plan editor beside the photos, fixes it and presses "${L.add}". Say in note what you could not see or guessed.
- A plan: version ${F.version}, a name and up to ${F.masses} masses. Each is an outline seen from above in blocks (${outlines} or a ${OUTLINE_POLYGON} of up to ${F.corners} corners), floors and floorHeight (blocks a floor, default ${F.floorHeight.usual}, at most ${F.floorHeight.most}: a nave or barn is one tall floor), walls, an optional band at each floor line and cornerPosts, one roof, windows, doors and extras. The front faces the viewer of the main photo; x runs left to right, z from back to front. A mass standing on another (a lantern, a pagoda's storeys) gives at.y, the height it starts at; masses side by side (a terrace, a tower by its nave) give at.x and at.z.
- Sizes: one block is one metre. Use the user's own sizes first; otherwise count floors (3 to 4 m each) and scale widths from them. Whole blocks. Never over ${F.size.join(' by ')} blocks.
- Roofs: ${ROOF_FLAT} (with parapet), ${ROOFS_BETWEEN.join(', ')} or ${ROOF_SPIRE} (a steeple; it ignores pitch). pitch is the slope in degrees, ${F.pitch.least} to ${F.pitch.most} (default ${F.pitch.usual}; 20 to 30 is low, 50 to 65 steep); ridge says whether a gable runs ${F.ridges.join(' the front or ')} (gable end to the street); overhang ${F.overhang.join(' to ')} blocks (0 for terraces and flat roofs).
- Colours: #rrggbb in lower case, as the walls and roof look in daylight, not in shadow; the app picks the nearest blocks from the user's own textures. A material is a colour or a block, never both: give a block id only when the user names one or the wall is glass.
- Windows: one entry a pattern, at most ${F.windowPatterns}: sides, floors (${F.windowFloors.join(', ')} or a list), count a side a floor, width, height, sill. Doors, at most ${F.doors}: side, place (${F.doorPlaces.join(', ')}), width ${F.doorWidth.join(' or ')}, height ${F.doorHeight.join(' or ')}.
- Extras: up to ${F.chimneys} chimneys, a porch with steps, battlements, and sails for a windmill (length ${F.sails.join(' to ')}, the side they face).
- What a plan cannot do; say so when it matters: no ornaments, arches, balconies, dormers, curved or tapering walls, and nothing inside but floors and a ladder. It is a rough copy in shape, size, roof and colour: never claim it is exact.`;
}

/**
 * The text of a photo run's first message, sent with the photos (pictures first, ADR 0048).
 *
 * @param userWords - What the user typed beside the photos ("about 12 metres wide"), added as
 *   their own words; left out when empty.
 * @returns The guidance, at most {@link BUILDING_PLAN_REQUEST_MAX} characters before the user's
 *   words; the same text on every call.
 */
export function buildingPlanRequest(userWords = ''): string {
  request ??= requestText();
  const words = userWords.trim();
  return words === '' ? request : `${request}\nThe user says: ${words}`;
}
