/**
 * `MSM Bedrock report.txt` (ADR 0155 D1, D10): plain words, grouped (Goes, Goes with changes,
 * Left out), by part, sorted; the same lines the dialog shows, so the dialog reads them from
 * {@link reportSections}.
 *
 * Owner: B1303.
 */

import type { BedrockLeftOut } from '@msm/plugin-api';
import type { BedrockAddonPlan, BedrockAddonPlanElement, BedrockAddonRecord } from './index';

/** The report's file name, beside the add-on. @experimental */
export const REPORT_FILE = 'MSM Bedrock report.txt';

/** The parts of the add-on the report and the card count by (ADR 0155 D1, D6). @experimental */
export type BedrockReportPart =
  | 'blocks'
  | 'items'
  | 'recipes'
  | 'loot'
  | 'pictures'
  | 'sounds'
  | 'words'
  | 'mobs'
  | 'functions'
  | 'structures'
  | 'other';

/** The parts in the order the report lists them, with their headings. */
export const REPORT_PARTS: readonly (readonly [BedrockReportPart, string])[] = [
  ['blocks', 'Blocks'],
  ['items', 'Items'],
  ['recipes', 'Recipes'],
  ['loot', 'Loot tables'],
  ['pictures', 'Pictures'],
  ['sounds', 'Sounds'],
  ['words', 'Words'],
  ['mobs', 'Mobs'],
  ['functions', 'Functions'],
  ['structures', 'Structures'],
  ['other', 'Other things'],
];

/** The built-in kinds of D6's parts; every other kind is under "Other things". */
const PART_OF_KIND: Readonly<Record<string, BedrockReportPart>> = {
  'minecraft:function': 'functions',
  'minecraft:lang': 'words',
  'minecraft:loot_table': 'loot',
  'minecraft:recipe': 'recipes',
  'minecraft:sounds': 'sounds',
  'minecraft:structure_template': 'structures',
  'minecraft:tag/function': 'functions',
  'minecraft:tag/item': 'recipes',
  'msm:animation': 'mobs',
  'msm:block': 'blocks',
  'msm:building': 'structures',
  'msm:entity': 'mobs',
  'msm:geo_model': 'mobs',
  'msm:item': 'items',
};

/** The part of the report a kind is listed under. @experimental */
export function partOfKind(kind: string): BedrockReportPart {
  return PART_OF_KIND[kind] ?? 'other';
}

/** One element's lines: its name, and the lines under it. */
export interface ReportItem {
  name: string;
  /** The reason in words when the element is left out whole. */
  words?: string;
  /** The parts changed or left out (`- its ageing: ...`). */
  details: readonly string[];
}

/** One group of the report (Goes, Goes with changes, Left out), by part. */
export interface ReportSection {
  heading: string;
  count: number;
  parts: readonly { heading: string; items: readonly ReportItem[] }[];
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

const keyOf = (element: { id: string; kind: string }): string => `${element.kind}|${element.id}`;

/** A detail line: the part and its words. */
function detail(line: BedrockLeftOut): string {
  return line.part === undefined ? `- ${line.words}` : `- ${line.part}: ${line.words}`;
}

/**
 * The report's three groups, each by part and sorted by name: what the dialog shows.
 *
 * @experimental
 */
export function reportSections(plan: BedrockAddonPlan): ReportSection[] {
  const lines = new Map<string, BedrockLeftOut[]>();
  for (const line of plan.leftOut) {
    const key = keyOf(line.element);
    lines.set(key, [...(lines.get(key) ?? []), line]);
  }
  const section = (
    heading: string,
    status: BedrockAddonPlanElement['status'],
    item: (element: BedrockAddonPlanElement) => ReportItem,
  ): ReportSection => {
    const chosen = plan.elements.filter((element) => element.status === status);
    const parts = REPORT_PARTS.map(([part, partHeading]) => ({
      heading: partHeading,
      items: chosen
        .filter((element) => element.part === part)
        .map(item)
        .sort((a, b) => compare(a.name, b.name) || compare(a.words ?? '', b.words ?? '')),
    })).filter((part) => part.items.length > 0);
    return { heading, count: chosen.length, parts };
  };
  return [
    section('Goes', 'goes', (element) => ({ name: element.name, details: [] })),
    section('Goes with changes', 'changes', (element) => ({
      name: element.name,
      details: (lines.get(keyOf(element)) ?? []).map(detail),
    })),
    section('Left out', 'left-out', (element) => {
      const own = lines.get(keyOf(element)) ?? [];
      const whole = own.find((line) => line.part === undefined);
      return {
        name: element.name,
        words: whole?.words ?? 'It does not go to Bedrock.',
        details: own.filter((line) => line !== whole).map(detail),
      };
    }),
  ];
}

/** The version as players read it, `1.0.3`. */
function versionText(record: BedrockAddonRecord | undefined): string {
  return record === undefined ? '' : record.version.join('.');
}

/**
 * The text of `MSM Bedrock report.txt`.
 *
 * @experimental
 */
export function reportText(plan: BedrockAddonPlan, projectName: string): string {
  const out: string[] = ['MSM Bedrock report', ''];
  const version = versionText(plan.record);
  const left = plan.elements.filter((e) => e.status === 'left-out').length;
  const one = (count: number, singular: string, plural: string): string =>
    `${count} ${count === 1 ? singular : plural}`;
  out.push(
    `${projectName}: add-on version ${version} for Bedrock ${plan.bedrockVersion} or newer.`,
    `${one(plan.goes.length, 'goes', 'go')} to Bedrock, ` +
      `${one(plan.goesWithChanges.length, 'goes', 'go')} with changes, ` +
      `${one(left, 'is', 'are')} left out.`,
  );
  for (const section of reportSections(plan)) {
    out.push('', `${section.heading} (${section.count})`);
    for (const part of section.parts) {
      out.push(`  ${part.heading} (${part.items.length})`);
      for (const item of part.items) {
        out.push(item.words === undefined ? `    ${item.name}` : `    ${item.name}: ${item.words}`);
        for (const line of item.details) out.push(`      ${line}`);
      }
    }
  }
  if (plan.notes.length > 0) {
    out.push('', 'Notes');
    for (const note of plan.notes) out.push(`  ${note}`);
  }
  return `${out.join('\n')}\n`;
}
