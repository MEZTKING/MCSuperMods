/**
 * `report.md` of the picture quality report (ADR 0140 D9): what was drawn, every case past its
 * group's threshold, what moved since the goldens and the worst ten per check for the recipes and the materials.
 * Pure: the same numbers give the same text.
 *
 * @packageDocumentation
 */

import {
  type MovedMetric,
  QUALITY_METRICS,
  type QualityEngine,
  type QualityMetricInfo,
  type QualityMetricsFile,
  type QualityThresholdsFile,
  type ThresholdFinding,
} from '../../packages/plugins/library/test/art-quality-measure.ts';

/** What the report is built from. */
export interface ReportInput {
  readonly measured: QualityMetricsFile;
  readonly thresholds: QualityThresholdsFile | undefined;
  /** The goldens, when there are any. */
  readonly golden: QualityMetricsFile | undefined;
  readonly findings: readonly ThresholdFinding[];
  readonly moved: readonly MovedMetric[];
  /** The sheets written beside the report. */
  readonly sheets: readonly string[];
  /** The command line's selection in words, when it narrowed the cases. */
  readonly selection?: string | undefined;
}

const ENGINES: readonly { engine: QualityEngine; title: string }[] = [
  { engine: 'blockloom', title: 'Blockloom recipes' },
  { engine: 'material', title: 'Core materials' },
];

const engineOf = (id: string): QualityEngine => id.slice(0, id.indexOf('/')) as QualityEngine;

const short = (id: string): string => id.slice(id.indexOf('/') + 1);

const format = (value: number | undefined): string =>
  value === undefined ? '-' : String(Math.round(value * 10_000) / 10_000);

function worstTen(
  input: ReportInput,
  info: QualityMetricInfo,
  engine: QualityEngine,
): { id: string; value: number; past: boolean }[] {
  const rows: { id: string; value: number; past: boolean }[] = [];
  for (const [id, measured] of Object.entries(input.measured.cases)) {
    if (engineOf(id) !== engine) continue;
    const value = measured.metrics[info.id];
    if (value === undefined) continue;
    const past = input.findings.some((finding) => finding.id === id && finding.metric === info.id);
    rows.push({ id, value, past });
  }
  rows.sort((a, b) =>
    a.value === b.value
      ? a.id < b.id
        ? -1
        : 1
      : info.better === 'higher'
        ? a.value - b.value
        : b.value - a.value,
  );
  return rows.slice(0, 10);
}

/** The text of `report.md`. */
export function buildReport(input: ReportInput): string {
  const { measured } = input;
  const ids = Object.keys(measured.cases);
  const count = (engine: QualityEngine): number =>
    ids.filter((id) => engineOf(id) === engine).length;
  const lines: string[] = [
    '# Picture quality report',
    '',
    'Written by `node tools/art-quality/index.ts` (ADR 0140 D9). The block recipes MSM draws ' +
      "with Blockloom and the core's materials on side and top in the three " +
      `finishes, each drawn in ${measured.colours.join(', ')} (and the materials in their own ` +
      `colours) with seeds ${measured.seeds.join(', ')}; each number is the worst over those ` +
      `pictures. Blockloom engine ${measured.engineVersion}.`,
    '',
    `- Cases: ${ids.length} (${count('blockloom')} Blockloom recipes, ${count('material')} ` +
      'material faces).',
    ...(input.selection === undefined ? [] : [`- Selection: ${input.selection}.`]),
    `- Sheets: ${input.sheets.length === 0 ? 'none' : input.sheets.map((sheet) => `\`${sheet}\``).join(', ')}.`,
    '- Thresholds and goldens: `packages/plugins/library/test/fixtures/art-quality/`.',
    '',
    '## Past a threshold',
    '',
  ];
  if (input.thresholds === undefined) {
    lines.push('No thresholds file yet.', '');
  } else if (input.findings.length === 0) {
    lines.push('None.', '');
  } else {
    lines.push('| Case | Group | Check | Value | Bound | Waived |', '|---|---|---|---|---|---|');
    for (const finding of input.findings) {
      lines.push(
        `| ${finding.id} | ${finding.group} | ${finding.metric} | ${format(finding.value)} | ` +
          `${format(finding.bound)} | ${finding.waiver ?? 'no'} |`,
      );
    }
    lines.push('');
  }
  lines.push('## What moved since the goldens', '');
  if (input.golden === undefined) {
    lines.push('No goldens yet.', '');
  } else if (input.moved.length === 0) {
    lines.push('Nothing: every number equals its golden.', '');
  } else {
    lines.push(
      '| Case | Check | Golden | Now | Change |',
      '|---|---|---|---|---|',
      ...input.moved.map(
        (move) =>
          `| ${move.id} | ${move.metric} | ${format(move.before)} | ${format(move.after)} | ` +
          `${move.change}${move.pastTolerance && move.change === 'worse' ? ', past the tolerance' : ''} |`,
      ),
      '',
    );
  }
  lines.push(
    '## The worst ten per check',
    '',
    'A bold number is past its group\'s threshold. "Higher is better" means a threshold is a floor.',
    '',
  );
  for (const info of QUALITY_METRICS) {
    const columns = ENGINES.map(({ engine }) => worstTen(input, info, engine));
    if (columns.every((column) => column.length === 0)) continue;
    lines.push(
      `### ${info.id}: ${info.label}`,
      '',
      `Check: ${info.check}; ${info.better} is better.`,
      '',
      `| # | ${ENGINES.map(({ title }) => title).join(' | ')} |`,
      `|---|${ENGINES.map(() => '---').join('|')}|`,
    );
    const depth = Math.max(...columns.map((column) => column.length));
    for (let row = 0; row < depth; row += 1) {
      const cells = columns.map((column) => {
        const cell = column[row];
        if (cell === undefined) return '';
        const value = cell.past ? `**${format(cell.value)}**` : format(cell.value);
        return `${short(cell.id)} ${value}`;
      });
      lines.push(`| ${row + 1} | ${cells.join(' | ')} |`);
    }
    lines.push('');
  }
  return `${lines.join('\n').trimEnd()}\n`;
}
