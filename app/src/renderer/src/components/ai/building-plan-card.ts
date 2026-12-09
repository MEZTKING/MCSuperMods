/**
 * The plans the AI helper read from photos and their card's words (ADR 0145 D6 part 2, A12;
 * brief B1124). Lazy with `photo-run.ts`, which fills it: nothing of the first paint imports
 * this file.
 *
 * A plan is kept here by project once the helper has called `propose_building_plan` (main's
 * loop has checked it with `@msm/buildings`' checker). Nothing touches the project: the plan
 * editor (B1127), registered with {@link setBuildingPlanEditor}, opens the plan, and the user
 * adds the building there.
 *
 * @packageDocumentation
 */

import { create } from 'zustand';

/** The card's words. */
export const BUILDING_PLAN_CARD_WORDS = Object.freeze({
  title: 'A building from your photos',
  open: 'Open in the plan editor',
  discard: 'Not this one',
  /** Under the plan, always: what a plan is (ADR 0145 D6). */
  rough:
    'A rough copy: the shape, size, roof and colours. Fix it in the plan editor before you add it.',
  /** Before the helper's own words. */
  noteLabel: 'The helper says:',
  /** The transcript's label of the request that went with the photos. */
  sent: 'How to read photos of a building went with this message.',
  /** The message shown as the user's when they typed nothing beside the photos. */
  ask: 'Read my photos.',
});

/** A plan the helper proposed: the tool's checked input. */
export interface ProposedBuildingPlan {
  /** The building plan (`BuildingPlan` of `@msm/buildings/plan`), as main's checker answered it. */
  plan: unknown;
  /** What the helper read and was unsure of. */
  note: string;
}

/** Opens a proposed plan in the plan editor. */
export type BuildingPlanEditor = (proposal: ProposedBuildingPlan, root: string) => void;

interface BuildingPlanState {
  /** The newest proposed plan of each project, by its root. */
  plans: Readonly<Record<string, ProposedBuildingPlan>>;
  /** The plan editor's opener, once B1127's editor is loaded. */
  editor: BuildingPlanEditor | null;
}

/** The proposed plans; the card and the plan editor read it. */
export const useBuildingPlanStore = create<BuildingPlanState>()(() => ({
  plans: {},
  editor: null,
}));

/** Registers (or, with `null`, removes) the plan editor the card's button opens. */
export function setBuildingPlanEditor(editor: BuildingPlanEditor | null): void {
  useBuildingPlanStore.setState({ editor });
}

/** Puts a project's proposed plan away. */
export function discardBuildingPlan(root: string): void {
  useBuildingPlanStore.setState((state) => {
    const { [root]: _gone, ...plans } = state.plans;
    return { plans };
  });
}

/** Whether a value is a plain object. */
export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** A roof shape in plain words; the shape's own word for one this file does not know. */
const ROOF_WORDS: Readonly<Record<string, string>> = Object.freeze({
  flat: 'a flat roof',
  gable: 'a gable roof',
  hip: 'a hip roof',
  shed: 'a sloping roof',
  gambrel: 'a barn roof',
  mansard: 'a mansard roof',
  pyramid: 'a pyramid roof',
  cone: 'a cone roof',
  dome: 'a dome',
  spire: 'a spire',
});

function outlineWords(footprint: unknown): string {
  if (!isRecord(footprint)) return '';
  if (typeof footprint.diameter === 'number') return `round, ${footprint.diameter} blocks across`;
  if (typeof footprint.width === 'number' && typeof footprint.depth === 'number') {
    return `${footprint.width} by ${footprint.depth} blocks`;
  }
  return '';
}

/**
 * A plan in plain words, a line a part: "Gabled cottage, 1 part." then "9 by 6 blocks, 1 floor,
 * a gable roof." Reads the plan loosely, so a plan this file is older than still gets its name.
 */
export function buildingPlanLines(plan: unknown): string[] {
  const value = isRecord(plan) ? plan : {};
  const masses = Array.isArray(value.masses) ? value.masses.filter(isRecord) : [];
  const name = typeof value.name === 'string' && value.name.trim() !== '' ? value.name : 'A plan';
  const lines = [`${name}, ${count(masses.length, 'part', 'parts')}.`];
  for (const mass of masses) {
    const roof = isRecord(mass.roof) && typeof mass.roof.shape === 'string' ? mass.roof.shape : '';
    const parts = [
      outlineWords(mass.footprint),
      typeof mass.floors === 'number' ? count(mass.floors, 'floor', 'floors') : '',
      roof === '' ? '' : (ROOF_WORDS[roof] ?? `a ${roof} roof`),
    ].filter((part) => part !== '');
    if (parts.length === 0) continue;
    const label = typeof mass.name === 'string' && mass.name.trim() !== '' ? `${mass.name}: ` : '';
    const text = `${label}${parts.join(', ')}.`;
    lines.push(text.charAt(0).toUpperCase() + text.slice(1));
  }
  return lines;
}
