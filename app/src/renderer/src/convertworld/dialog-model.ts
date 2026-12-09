/**
 * Convert a world's dialog as data (ADR 0146 D1 as amended by A2, A3, A5 and A6; B1146): the
 * order of **To**, the places **Where** offers, the panel **What will not come along**, the words
 * of a run's progress, a refusal's title, the space and the report main wrote. Pure: no DOM and
 * no React, so it runs in Node tests. Every sentence about a world comes from main; this file only
 * chooses, orders and frames them.
 *
 * @packageDocumentation
 */

import type {
  ConvertWorldDestination,
  ConvertWorldEdition,
  ConvertWorldLine,
  ConvertWorldPlan,
  ConvertWorldProgress,
  ConvertWorldRefusalCode,
  ConvertWorldRoute,
  ConvertWorldSource,
  ConvertWorldStep,
} from '../../../shared/convert-world';

/** The dialog's name, in the menu, the palette and its title. */
export const CONVERT_A_WORLD = 'Convert a world';

// ---------------------------------------------------------------------------------------------
// From
// ---------------------------------------------------------------------------------------------

/** The sources in groups for **From**: Java worlds first, each group in main's order. */
export function sourceGroups(
  sources: readonly ConvertWorldSource[],
): { label: string; sources: ConvertWorldSource[] }[] {
  const groups = new Map<string, ConvertWorldSource[]>();
  for (const edition of ['java', 'bedrock'] as const) {
    for (const source of sources) {
      if (source.edition !== edition) continue;
      const label = `${edition === 'java' ? 'Java' : 'Bedrock'}: ${source.place}`;
      const group = groups.get(label);
      if (group === undefined) groups.set(label, [source]);
      else group.push(source);
    }
  }
  return [...groups].map(([label, list]) => ({ label, sources: list }));
}

/** A source as one line of the list: its name, then the version that last saved it. */
export function sourceLabel(source: ConvertWorldSource): string {
  return source.version === null ? source.name : `${source.name} (${source.version})`;
}

// ---------------------------------------------------------------------------------------------
// To
// ---------------------------------------------------------------------------------------------

/**
 * **To** in order (D1, A2): for a Java world Bedrock first, for a Bedrock world Java first (main
 * marks its default Java route); the default route first within its edition; older versions
 * apart, for **More options**. Otherwise main's order.
 */
export function orderRoutes(plan: Pick<ConvertWorldPlan, 'routes' | 'source'>): {
  shown: ConvertWorldRoute[];
  older: ConvertWorldRoute[];
} {
  const first: ConvertWorldEdition = plan.source.edition === 'java' ? 'bedrock' : 'java';
  const rank = (route: ConvertWorldRoute): number =>
    (route.edition === first ? 0 : 2) + (route.default ? 0 : 1);
  const indexed = plan.routes.map((route, index) => ({ route, index }));
  indexed.sort((a, b) => rank(a.route) - rank(b.route) || a.index - b.index);
  const routes = indexed.map((entry) => entry.route);
  return {
    shown: routes.filter((route) => !route.older),
    older: routes.filter((route) => route.older),
  };
}

/** The route a plan planned, or `undefined`. */
export function plannedRoute(plan: ConvertWorldPlan): ConvertWorldRoute | undefined {
  return plan.routes.find((route) => route.id === plan.route);
}

// ---------------------------------------------------------------------------------------------
// Where
// ---------------------------------------------------------------------------------------------

/** One choice of **Where**. */
export type WhereChoice =
  | { kind: 'destination'; id: string; label: string }
  | { kind: 'folder'; id: 'choose-folder'; label: string }
  | { kind: 'mcworld'; id: 'choose-mcworld'; label: string };

/**
 * The places a result of `edition` may go (D1): a game folder's `saves/` for Java, Bedrock's
 * worlds folder for Bedrock, the folders and files chosen before, then a new folder, and a
 * `.mcworld` file for a Bedrock result.
 */
export function whereChoices(
  destinations: readonly ConvertWorldDestination[],
  edition: ConvertWorldEdition,
): WhereChoice[] {
  const choices: WhereChoice[] = destinations
    .filter((destination) => destination.edition === null || destination.edition === edition)
    .map((destination) => ({
      kind: 'destination',
      id: destination.id,
      label:
        destination.kind === 'saves'
          ? `${destination.name}: its worlds`
          : destination.kind === 'bedrock'
            ? `${destination.name}: Bedrock’s worlds`
            : destination.name,
    }));
  choices.push({ kind: 'folder', id: 'choose-folder', label: 'A folder I choose…' });
  if (edition === 'bedrock') {
    choices.push({ kind: 'mcworld', id: 'choose-mcworld', label: 'A .mcworld file…' });
  }
  return choices;
}

// ---------------------------------------------------------------------------------------------
// Which player is you?
// ---------------------------------------------------------------------------------------------

/** A player file as the list shows it: the name, else the day it was last played. */
export function playerLabel(player: {
  uuid: string;
  name: string | null;
  lastPlayed: string | null;
}): string {
  if (player.name !== null) return player.name;
  const day = player.lastPlayed?.slice(0, 10);
  return day === undefined
    ? `A player (${player.uuid.slice(0, 8)})`
    : `A player last here on ${day} (${player.uuid.slice(0, 8)})`;
}

/** Whether the dialog asks **Which player is you?** (A3): the plan asks, or the user chose. */
export function asksForPlayer(plan: ConvertWorldPlan, chosen: string | null): boolean {
  return plan.players.length > 0 && (plan.needsPlayer || chosen !== null);
}

// ---------------------------------------------------------------------------------------------
// What will not come along
// ---------------------------------------------------------------------------------------------

/** The panel's order: mobs and other entities first (A3), then main's order. */
const PANEL_ORDER = ['entities', 'players', 'player'];

/** The panel **What will not come along**, or `null` when it is not shown. */
export interface Panel {
  title: string;
  lines: ConvertWorldLine[];
}

/**
 * The panel before **Convert** (A3): shown on every run through the converter, a Java world going
 * back a version included, with mobs and other entities first; on the game's own upgrade only
 * when main has a line (its biomes). A converter run whose world has no entities still says
 * that the converter never carries them.
 */
export function willNotComeAlong(plan: ConvertWorldPlan): Panel | null {
  const throughConverter = plan.runs > 0;
  if (!throughConverter && plan.willNotComeAlong.length === 0) return null;
  const rank = (line: ConvertWorldLine): number => {
    const at = PANEL_ORDER.indexOf(line.key);
    return at === -1 ? PANEL_ORDER.length : at;
  };
  const lines = plan.willNotComeAlong
    .map((line, index) => ({ line, index }))
    .sort((a, b) => rank(a.line) - rank(b.line) || a.index - b.index)
    .map((entry) => entry.line);
  if (throughConverter && !lines.some((line) => line.key === 'entities')) {
    lines.unshift({
      key: 'entities',
      text: 'Mobs and other entities are never carried by the converter (paintings and item frames are). This world has none to lose.',
    });
  }
  if (!throughConverter) {
    lines.unshift({
      key: 'upgrade',
      text: 'Minecraft opens the world once in the newer version and keeps everything else, mobs included.',
    });
  }
  return { title: 'What will not come along', lines };
}

// ---------------------------------------------------------------------------------------------
// Space, memory and refusals
// ---------------------------------------------------------------------------------------------

/** Bytes in words: MB below a gigabyte, GB with one decimal above. */
export function sizeWords(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  return `${Math.max(1, Math.ceil(bytes / 1024 ** 2)).toLocaleString('en-GB')} MB`;
}

/** The space line: the world's size, what the run needs and what is free. */
export function spaceWords(space: ConvertWorldPlan['space']): string {
  const free = space.freeBytes === null ? '' : ` ${sizeWords(space.freeBytes)} are free.`;
  return `The world is ${sizeWords(space.worldBytes)}. Converting it needs about ${sizeWords(space.neededBytes)} free while it runs.${free}`;
}

/** The brief's sentence for a world that may be too large (A5). */
export const TOO_LARGE =
  'This world may be too large to convert on this computer. You can still try.';

/** A refusal's or a problem's title; main's message says the rest. */
export function refusalTitle(code: ConvertWorldRefusalCode): string {
  switch (code) {
    case 'no-java':
      return 'Java is needed';
    case 'no-space':
      return 'Not enough space';
    case 'unsupported-version':
      return 'This version cannot be converted';
    case 'world-open':
      return 'The world is open in the game';
    case 'not-a-world':
      return 'That is not a world';
    case 'needs-player':
      return 'Choose which player is you';
    case 'no-where':
      return 'Choose where it goes';
    case 'eula-needed':
      return 'The Minecraft EULA first';
    case 'busy':
      return 'Another conversion is running';
    case 'cancelled':
      return 'Stopped';
    default:
      return 'It cannot be converted';
  }
}

// ---------------------------------------------------------------------------------------------
// Progress
// ---------------------------------------------------------------------------------------------

/** The steps a run shows in its list, in order (not the ends). */
export const SHOWN_STEPS: readonly ConvertWorldStep[] = [
  'checking',
  'downloading',
  'backing-up',
  'copying',
  'converting',
  'packing',
  'upgrading',
  'counting',
  'reporting',
  'placing',
];

/** What the progress line shows: the step, the figure as given, and the sentences. */
export interface ProgressView {
  /** The step's name in words, with the run of the runs. */
  step: string;
  /** The figure exactly as given (the converter's is not time), or `null`. */
  figure: string | null;
  /** The compaction sentence (A5), or `null`. */
  sentence: string | null;
  /** The **still working** sign: one to three dots, moved by the heartbeat. */
  dots: string;
  /** A quiet spell, said when the converter has printed nothing for a while. */
  quiet: string | null;
}

/** The compaction sentence (A5). */
export const PACKING_SENTENCE =
  'Packing the Bedrock world. This can take several minutes, and the figure may stand still while it does.';

/** The progress line of a run: no "time left", ever (A5). */
export function progressView(progress: ConvertWorldProgress, runs: number): ProgressView {
  const ofRuns = progress.run !== null && runs > 1 ? ` (run ${progress.run} of ${runs})` : '';
  const quietSeconds = Math.floor(progress.quietMs / 1000);
  return {
    step: `${progress.message}${ofRuns}`,
    figure: progress.percent === null ? null : `${progress.percent}%`,
    sentence: progress.step === 'packing' ? PACKING_SENTENCE : null,
    dots: '.'.repeat((progress.beat % 3) + 1),
    quiet:
      quietSeconds >= 30
        ? `Nothing new printed for ${quietSeconds} seconds; it is still running.`
        : null,
  };
}

/** Whether a step ends a run. */
export function isEnd(step: ConvertWorldStep): boolean {
  return step === 'done' || step === 'failed' || step === 'cancelled';
}

/** The steps seen so far, in their order, for the list that fills as the run goes. */
export function stepsSeen(
  seen: ReadonlySet<ConvertWorldStep>,
  current: ConvertWorldStep | null,
): { step: ConvertWorldStep; state: 'done' | 'now' }[] {
  return SHOWN_STEPS.filter((step) => seen.has(step)).map((step) => ({
    step,
    state: step === current ? 'now' : 'done',
  }));
}

// ---------------------------------------------------------------------------------------------
// The report
// ---------------------------------------------------------------------------------------------

/** A line of a report group (`@msm/interop`'s `ReportLine`). */
export interface ReportLine {
  text: string;
  count?: number;
  detail?: ReportLine[];
}

/** A count on both sides (`ReportCount`). */
export interface ReportCount {
  label: string;
  source: number;
  result: number;
}

/** The report as data (`@msm/interop`'s `ReportSummary`), checked. */
export interface ReportView {
  from: string;
  to: string;
  backup: string | null;
  method: string;
  dimensions: { dimension: string; name: string; counts: ReportCount[] }[];
  world: ReportCount[];
  groups: { key: string; title: string; lines: ReportLine[] }[];
  notes: string[];
}

/** The group titles, as the report's text has them (`REPORT_TITLES`). */
export const REPORT_GROUPS = [
  ['sameBlock', 'The same block under Bedrock’s name'],
  ['becameAnother', 'Became another block'],
  ['biomes', 'Biomes that changed'],
  ['leftOut', 'Left out'],
] as const;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function lineOf(value: unknown, depth = 0): ReportLine | null {
  if (!isRecord(value) || typeof value.text !== 'string') return null;
  const line: ReportLine = { text: value.text };
  if (typeof value.count === 'number') line.count = value.count;
  if (depth < 3 && Array.isArray(value.detail)) {
    const detail = value.detail.flatMap((entry) => lineOf(entry, depth + 1) ?? []);
    if (detail.length > 0) line.detail = detail;
  }
  return line;
}

function countOf(value: unknown): ReportCount | null {
  if (!isRecord(value) || typeof value.label !== 'string') return null;
  if (typeof value.source !== 'number' || typeof value.result !== 'number') return null;
  return { label: value.label, source: value.source, result: value.result };
}

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];

/**
 * The report main sent (`summary`, typed `unknown` across the channel) as the view shows it, or
 * `null` when it is not one; anything malformed inside is left out rather than shown wrong.
 */
export function reportView(summary: unknown): ReportView | null {
  if (!isRecord(summary) || typeof summary.from !== 'string' || typeof summary.to !== 'string') {
    return null;
  }
  const dimensions = (Array.isArray(summary.dimensions) ? summary.dimensions : []).flatMap(
    (entry) => {
      if (!isRecord(entry) || typeof entry.name !== 'string') return [];
      const counts = (Array.isArray(entry.counts) ? entry.counts : []).flatMap(
        (count) => countOf(count) ?? [],
      );
      return [
        {
          dimension: typeof entry.dimension === 'string' ? entry.dimension : entry.name,
          name: entry.name,
          counts,
        },
      ];
    },
  );
  const lines = (value: unknown): ReportLine[] =>
    (Array.isArray(value) ? value : []).flatMap((entry) => lineOf(entry) ?? []);
  return {
    from: summary.from,
    to: summary.to,
    backup: typeof summary.backup === 'string' ? summary.backup : null,
    method: typeof summary.method === 'string' ? summary.method : '',
    dimensions,
    world: (Array.isArray(summary.world) ? summary.world : []).flatMap(
      (count) => countOf(count) ?? [],
    ),
    groups: REPORT_GROUPS.map(([key, title]) => ({ key, title, lines: lines(summary[key]) })),
    notes: strings(summary.notes),
  };
}

/** A number with thousands commas, as the report's text writes them. */
export function countWords(n: number): string {
  return n.toLocaleString('en-GB');
}

// ---------------------------------------------------------------------------------------------
// The open project's blocks (A4)
// ---------------------------------------------------------------------------------------------

/** The block kind whose elements go to main as the project's blocks. */
const BLOCK_KIND = 'msm:block';

/**
 * The open project's blocks for the plan's mapping (A4): every block element of a namespace
 * other than `minecraft`, by id. The look is left to main (ADR 0145 D7's rule).
 */
export function projectBlocks(
  namespaces: readonly { name: string; elements: readonly { id: string; kind: string }[] }[],
  max: number,
): { id: string; look: null }[] {
  return namespaces
    .filter((namespace) => namespace.name !== 'minecraft')
    .flatMap((namespace) => namespace.elements)
    .filter((element) => element.kind === BLOCK_KIND)
    .slice(0, max)
    .map((element) => ({ id: element.id, look: null }));
}

// ---------------------------------------------------------------------------------------------
// The result's map
// ---------------------------------------------------------------------------------------------

/** The last part of a path, either separator. */
export function lastPart(path: string): string {
  const parts = path.split(/[\\/]/).filter((part) => part.length > 0);
  return parts[parts.length - 1] ?? path;
}
