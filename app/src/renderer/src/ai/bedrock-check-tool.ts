/**
 * The AI helper's `bedrock_check` (ADR 0155 D15; B1316): what **Export for Bedrock…** would make
 * of the mod as it is, in the words the app shows: the card **What Bedrock gets** (its version
 * line, summary and counts, `export-bedrock-model.ts`), the dialog's limits sentence, and each
 * thing that goes with changes or is left out with its lines, each line's sentence the lowering's
 * own or its reason's (`plain-problems-bedrock.ts`, B1317); with an id, that one thing with the
 * On Bedrock tab's status words; each line with the field (`at`) or section it is said at in a mod
 * made for Bedrock (ADR 0160 D9; B1443). Read-only: it gathers the mod as the dialog does (`gather.ts`)
 * and asks main for the plan (`bedrockExport:plan`), which writes nothing. Never a file, never an
 * export: the helper never exports (ADR 0155 D15, vetoable default 8).
 *
 * Loaded when first asked (a chunk of its own), so the gatherer and the words stay out of the
 * first paint.
 *
 * @packageDocumentation
 */

import type {
  BedrockAddonPlan,
  BedrockAddonPlanElement,
  BedrockElementStatus,
} from '@msm/exporters/bedrock-addon';
import type { BedrockLeftOut, BedrockLeftOutReason } from '@msm/plugin-api';
import type { BedrockExportPlatform } from '../../../shared/bedrock-export';
import {
  BEDROCK_WORDS,
  cardCounts,
  summaryLine,
  versionLine,
} from '../components/bedrock-export/export-bedrock-model';
import { type BedrockGatherSource, gatherRequest } from '../components/bedrock-export/gather';
import { ON_BEDROCK_WORDS } from '../components/bedrock-export/on-bedrock-model';
import { bedrockLeftOutWords } from '../session/plain-problems-bedrock';

/** Why the check cannot be given; the message is for the model. */
export class BedrockCheckUnavailable extends Error {
  /** `not_found`, `ambiguous` (several things share the id: `choices`) or `unavailable`. */
  readonly code: 'not_found' | 'ambiguous' | 'unavailable';
  /** The kinds of the things that share the id, when `ambiguous`. */
  readonly choices: readonly { id: string; kind: string }[];

  constructor(
    code: BedrockCheckUnavailable['code'],
    message: string,
    choices: readonly { id: string; kind: string }[] = [],
  ) {
    super(message);
    this.name = 'BedrockCheckUnavailable';
    this.code = code;
    this.choices = choices;
  }
}

/** The sentence when the window has no Export for Bedrock (a test window, or no main). */
export const BEDROCK_CHECK_NO_EXPORT =
  'This window cannot work out what goes to Bedrock. Tell the user to use File, Export, "Export for Bedrock…".';

/** The status words of the On Bedrock tab, by the plan's status. */
const STATUS_WORDS: Readonly<Record<BedrockElementStatus, string>> = {
  goes: ON_BEDROCK_WORDS.goes,
  changes: ON_BEDROCK_WORDS.changes,
  'left-out': ON_BEDROCK_WORDS.leftOut,
  carried: ON_BEDROCK_WORDS.carried,
};

/**
 * One line of a thing: the part (absent for all of it), the reason and the sentence why, and where
 * it is said in the thing's Studio (ADR 0160 D3, D9; B1443): `at`, the JSON pointer of the field
 * in the thing's data, or `section`, its Studio section (`name`: the Name field), as the field
 * notes show it; neither for a line said at the Studio's head.
 */
export interface BedrockCheckLine {
  readonly part?: string;
  readonly reason: BedrockLeftOutReason;
  readonly sentence: string;
  readonly at?: string;
  readonly section?: string;
}

/** One thing of the mod as the add-on takes it. */
export interface BedrockCheckThing {
  readonly id: string;
  readonly kind: string;
  /** Its name in words. */
  readonly name: string;
  /** `goes`, `changes`, `left-out` or `carried`. */
  readonly status: BedrockElementStatus;
  /** The On Bedrock tab's words for the status. */
  readonly says: string;
  /** What of it is left out or changed. */
  readonly lines: readonly BedrockCheckLine[];
}

/** One thing asked by its id, with its Bedrock identifier. */
export interface BedrockCheckOne extends BedrockCheckThing {
  readonly bedrockId: string;
}

/** The whole mod: the card's words, the counts and the things with something left out. */
export interface BedrockCheckWhole {
  /** The card's version line. */
  readonly version: string;
  /** The card's summary line. */
  readonly summary: string;
  /** The card's counts in words ("3 blocks"), the parts that hold something. */
  readonly counts: readonly string[];
  /** How many things go whole, go with changes, are left out or go with the things using them. */
  readonly goes: number;
  readonly goesWithChanges: number;
  readonly leftOut: number;
  readonly carried: number;
  /** Notes about the packs themselves. */
  readonly notes: readonly string[];
  /** What stays on Java, the dialog's sentence. */
  readonly limits: string;
  /** The things left out whole first, then those that go with changes, each by name. */
  readonly things: readonly BedrockCheckThing[];
}

const keyOf = (element: { id: string; kind: string }): string => `${element.kind}|${element.id}`;

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** The lines of each element, by its key, in the plan's order. */
function linesByElement(plan: BedrockAddonPlan): Map<string, BedrockCheckLine[]> {
  const lines = new Map<string, BedrockCheckLine[]>();
  for (const line of plan.leftOut as readonly BedrockLeftOut[]) {
    const key = keyOf(line.element);
    const list = lines.get(key) ?? [];
    list.push({
      ...(line.part === undefined ? {} : { part: line.part }),
      reason: line.reason,
      sentence: bedrockLeftOutWords(line),
      ...(line.at === undefined ? {} : { at: line.at }),
      ...(line.section === undefined ? {} : { section: line.section }),
    });
    lines.set(key, list);
  }
  return lines;
}

function thingOf(
  element: BedrockAddonPlanElement,
  lines: ReadonlyMap<string, readonly BedrockCheckLine[]>,
): BedrockCheckThing {
  return {
    id: element.id,
    kind: element.kind,
    name: element.name,
    status: element.status,
    says: STATUS_WORDS[element.status],
    lines: lines.get(keyOf(element)) ?? [],
  };
}

/** The whole mod's check from a plan. */
export function bedrockCheckWhole(plan: BedrockAddonPlan): BedrockCheckWhole {
  const lines = linesByElement(plan);
  const count = (status: BedrockElementStatus): number =>
    plan.elements.filter((element) => element.status === status).length;
  const rank = (status: BedrockElementStatus): number => (status === 'left-out' ? 0 : 1);
  const things = plan.elements
    .filter((element) => element.status === 'left-out' || element.status === 'changes')
    .map((element) => thingOf(element, lines))
    .sort(
      (a, b) =>
        rank(a.status) - rank(b.status) ||
        compare(a.name, b.name) ||
        compare(a.kind, b.kind) ||
        compare(a.id, b.id),
    );
  return {
    version: versionLine(plan),
    summary: summaryLine(plan),
    counts: cardCounts(plan).map((entry) => entry.words),
    goes: count('goes'),
    goesWithChanges: count('changes'),
    leftOut: count('left-out'),
    carried: count('carried'),
    notes: [...plan.notes],
    limits: BEDROCK_WORDS.limits,
    things,
  };
}

/**
 * One thing's check from a plan.
 *
 * @throws BedrockCheckUnavailable `not_found` when no thing of the plan has the id (and kind),
 *   `ambiguous` with the kinds when several share the id and no kind is given.
 */
export function bedrockCheckOne(
  plan: BedrockAddonPlan,
  id: string,
  kind: string | undefined,
): BedrockCheckOne {
  const matches = plan.elements.filter(
    (element) => element.id === id && (kind === undefined || element.kind === kind),
  );
  if (matches.length === 0) {
    throw new BedrockCheckUnavailable(
      'not_found',
      `${id}${kind === undefined ? '' : ` (${kind})`} is not among the things the add-on is made from. Call list_elements for the mod's ids; the mod's own settings (msm:mod and pack.mcmeta) become the add-on's manifests.`,
    );
  }
  if (matches.length > 1) {
    throw new BedrockCheckUnavailable(
      'ambiguous',
      `Several things are called ${id}; call bedrock_check again with the kind of the one you mean.`,
      matches.map((element) => ({ id: element.id, kind: element.kind })),
    );
  }
  const element = matches[0] as BedrockAddonPlanElement;
  return { ...thingOf(element, linesByElement(plan)), bedrockId: element.bedrockId };
}

/**
 * The plan of the mod as it is: gathered as the dialog gathers it, asked of main, nothing written.
 *
 * @throws BedrockCheckUnavailable `unavailable` with main's sentence when it cannot be worked out.
 */
export async function bedrockPlanOf(
  source: BedrockGatherSource,
  platform: BedrockExportPlatform | null,
): Promise<BedrockAddonPlan> {
  if (platform === null) throw new BedrockCheckUnavailable('unavailable', BEDROCK_CHECK_NO_EXPORT);
  let answer: Awaited<ReturnType<BedrockExportPlatform['plan']>>;
  try {
    answer = await platform.plan(await gatherRequest(source, platform));
  } catch (error) {
    throw new BedrockCheckUnavailable(
      'unavailable',
      error instanceof Error ? error.message : String(error),
    );
  }
  if (!answer.ok) throw new BedrockCheckUnavailable('unavailable', answer.message);
  return answer.plan;
}
