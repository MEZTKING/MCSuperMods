/**
 * The prompt's truth test for Will it slow the game? (ADR 0154 D12, B1295; ADR 0125 D7): a sibling
 * of `ai-prompt-truth.bedrock.test.ts`. Every label the line quotes is a constant of
 * `PERFORMANCE_LABELS`, and each is in the source of the place that shows it (the page's name in
 * its opener and the palette, the page's run, Fix it and Measure in Minecraft); the tool it names is a read-only tool of the catalogue that never runs the game; the
 * line says the levels are estimates, never milliseconds, and leaves running, fixing and measuring
 * to the user. Each check returns what it finds false, so the mutation cases prove that it bites.
 */

import { PERFORMANCE_LABELS, systemPrompt, TOOL_CATALOGUE } from '@msm/ai';
import { describe, expect, it } from 'vitest';
import { labelInSource, readRepoFile } from './ai-prompt-truth-sources';

const PERF = 'app/src/renderer/src/liveviews/perf';

/** The files the labels are shown by. */
const FILES = Object.freeze({
  open: `${PERF}/open.ts`,
  commands: 'app/src/renderer/src/commands/built-in-commands.ts',
  page: `${PERF}/PerfPage.tsx`,
  measure: `${PERF}/MeasureInGame.tsx`,
});

type FileKey = keyof typeof FILES;
type LabelKey = keyof typeof PERFORMANCE_LABELS;

/** Where each label is shown. */
const LABEL_FILES: Readonly<Record<LabelKey, readonly FileKey[]>> = Object.freeze({
  door: ['open', 'commands'],
  run: ['page', 'commands'],
  fix: ['page'],
  measure: ['page', 'measure'],
});

/** The tool the line names. */
const TOOL = 'performance_check';

/** The line of the topic. */
function lineOf(text: string): string {
  const head = `- "${PERFORMANCE_LABELS.door}"`;
  const line = text.split('\n').find((candidate) => candidate.startsWith(head));
  if (line === undefined) throw new Error(`No line starts with ${JSON.stringify(head)}.`);
  return line;
}

/** Every quoted label is a constant, and each constant is shown where the line says. */
function checkLabels(line: string, files: Readonly<Record<FileKey, string>>): string[] {
  const problems: string[] = [];
  const labels = new Set<string>(Object.values(PERFORMANCE_LABELS));
  for (const match of line.matchAll(/"([^"]+)"/g)) {
    const label = match[1] as string;
    if (!labels.has(label)) problems.push(`the line quotes "${label}", which no constant lists`);
  }
  for (const [key, label] of Object.entries(PERFORMANCE_LABELS) as [LabelKey, string][]) {
    if (!line.includes(`"${label}"`)) problems.push(`the line does not quote "${label}"`);
    for (const file of LABEL_FILES[key]) {
      if (!labelInSource(files[file], label))
        problems.push(`"${label}" is not shown by ${FILES[file]}`);
    }
  }
  return problems;
}

/** The line names the tool, which reads only and never runs the game. */
function checkTool(line: string, catalogue: readonly { name: string; group: string }[]): string[] {
  const problems: string[] = [];
  if (!line.includes(TOOL)) problems.push(`the line does not name ${TOOL}`);
  const tool = catalogue.find((entry) => entry.name === TOOL);
  if (tool === undefined) problems.push(`${TOOL} is not a tool of the catalogue`);
  else if (tool.group !== 'read') problems.push(`${TOOL} is not a read-only tool`);
  for (const entry of catalogue) {
    if (/measure|perf_run|run_perf|slow|lag/i.test(entry.name))
      problems.push(`${entry.name} looks like a tool that runs the check or the game`);
  }
  return problems;
}

/** The line says what the levels are and whose the buttons are. */
function checkLimits(line: string): string[] {
  const problems: string[] = [];
  if (!line.includes('estimates, never milliseconds'))
    problems.push('the line does not say the levels are estimates, never milliseconds');
  if (!line.includes("are the user's"))
    problems.push('the line does not leave running, fixing and measuring to the user');
  return problems;
}

describe('the Will it slow the game? words against the code (B1295)', () => {
  const text = systemPrompt();
  const line = lineOf(text);
  const files = Object.fromEntries(
    Object.entries(FILES).map(([key, path]) => [key, readRepoFile(path)]),
  ) as Record<FileKey, string>;

  it('quotes the page and its buttons as the app shows them', () => {
    expect(checkLabels(line, files)).toEqual([]);
  });

  it('matches the page’s name and the palette’s titles in their sources', () => {
    expect(files.open).toContain(`PERF_PAGE = '${PERFORMANCE_LABELS.door}';`);
    expect(files.commands).toContain(`title: '${PERFORMANCE_LABELS.door}',`);
    expect(files.commands).toContain(`title: '${PERFORMANCE_LABELS.run}',`);
  });

  it('names the read-only tool and no tool runs the check or the game', () => {
    expect(checkTool(line, TOOL_CATALOGUE)).toEqual([]);
    const description = TOOL_CATALOGUE.find((entry) => entry.name === TOOL)?.description ?? '';
    expect(description).toContain('It never runs the game and never gives milliseconds');
  });

  it('says the levels are estimates and the buttons are the user’s', () => {
    expect(checkLimits(line)).toEqual([]);
  });

  describe('mutations bite', () => {
    it('a button the page does not show', () => {
      const changed = {
        ...files,
        page: files.page.replaceAll(PERFORMANCE_LABELS.run, 'Run it for a while'),
      };
      expect(checkLabels(line, changed)).toEqual([
        `"${PERFORMANCE_LABELS.run}" is not shown by ${FILES.page}`,
      ]);
    });

    it('a quoted label no constant lists', () => {
      expect(checkLabels(`${line} "Make it faster"`, files)).toEqual([
        'the line quotes "Make it faster", which no constant lists',
      ]);
    });

    it('a line without its limits, and a tool that measures', () => {
      expect(checkLimits('no limits here')).toEqual([
        'the line does not say the levels are estimates, never milliseconds',
        'the line does not leave running, fixing and measuring to the user',
      ]);
      expect(
        checkTool(line, [...TOOL_CATALOGUE, { name: 'measure_in_game', group: 'propose' }]),
      ).toEqual(['measure_in_game looks like a tool that runs the check or the game']);
    });
  });
});
