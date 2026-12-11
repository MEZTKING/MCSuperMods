/**
 * The prompt's truth test for Project history (ADR 0153 D12, B1283; ADR 0125 D7): a sibling of
 * `ai-prompt-truth.publish.test.ts`. Every label the line quotes is a constant of
 * `HISTORY_LABELS`, each is shown in the source of its place (the File menu's entry and the
 * palette's title, the timeline's button, a point's actions, the AI helper's before point); no
 * tool of the catalogue reads, makes, names, deletes or restores a point, and the line says only
 * the user goes back. Each check returns what it finds false, so the mutation cases prove that it
 * bites.
 */

import { HISTORY_LABELS, systemPrompt, TOOL_CATALOGUE } from '@msm/ai';
import { describe, expect, it } from 'vitest';
import { labelInSource, readRepoFile } from './ai-prompt-truth-sources';

const RENDERER = 'app/src/renderer/src';

/** The files the labels are shown by. */
const FILES = Object.freeze({
  menu: 'app/src/main/menu.ts',
  commands: `${RENDERER}/commands/built-in-commands.ts`,
  view: `${RENDERER}/components/history/HistoryView.tsx`,
  compare: `${RENDERER}/components/history/actions/compare.action.tsx`,
  goBack: `${RENDERER}/components/history/actions/go-back.action.tsx`,
  ai: `${RENDERER}/components/ai/ai-controller.ts`,
});

type FileKey = keyof typeof FILES;
type LabelKey = keyof typeof HISTORY_LABELS;

/** Where each label is shown. */
const LABEL_FILES: Readonly<Record<LabelKey, readonly FileKey[]>> = Object.freeze({
  door: ['menu'],
  save: ['view', 'commands'],
  compare: ['compare'],
  goBack: ['goBack'],
  before: ['ai'],
});

/** The line of the topic. */
function lineOf(text: string): string {
  const head = `- "${HISTORY_LABELS.door}"`;
  const line = text.split('\n').find((candidate) => candidate.startsWith(head));
  if (line === undefined) throw new Error(`No line starts with ${JSON.stringify(head)}.`);
  return line;
}

/** Every quoted label is a constant, and each constant is shown where the line says. */
function checkLabels(line: string, files: Readonly<Record<FileKey, string>>): string[] {
  const problems: string[] = [];
  const labels = new Set<string>(Object.values(HISTORY_LABELS));
  for (const match of line.matchAll(/"([^"]+)"/g)) {
    const label = match[1] as string;
    if (!labels.has(label)) problems.push(`the line quotes "${label}", which no constant lists`);
  }
  for (const [key, label] of Object.entries(HISTORY_LABELS) as [LabelKey, string][]) {
    if (!line.includes(`"${label}"`)) problems.push(`the line does not quote "${label}"`);
    for (const file of LABEL_FILES[key]) {
      if (!labelInSource(files[file], label))
        problems.push(`"${label}" is not shown by ${FILES[file]}`);
    }
  }
  return problems;
}

/** The line says who goes back. */
function checkLimits(line: string): string[] {
  const problems: string[] = [];
  if (!line.includes('Only the user goes back'))
    problems.push('the line does not say who goes back');
  if (!line.includes('never go back yourself'))
    problems.push('the line does not keep the helper from going back');
  return problems;
}

/** No tool of the catalogue touches the history (the plan's `checkpoint` only reports progress). */
function checkTools(catalogue: readonly { name: string }[]): string[] {
  return catalogue
    .filter((entry) => /history|(^|_)points?(_|$)|restore|go_back|revert/i.test(entry.name))
    .map((entry) => `${entry.name} looks like a tool that changes the history`);
}

describe('the Project history words against the code (B1283)', () => {
  const text = systemPrompt();
  const line = lineOf(text);
  const files = Object.fromEntries(
    Object.entries(FILES).map(([key, path]) => [key, readRepoFile(path)]),
  ) as Record<FileKey, string>;

  it('quotes the door, the buttons and the before point as the app shows them', () => {
    expect(checkLabels(line, files)).toEqual([]);
  });

  it('matches the constants in their sources', () => {
    expect(files.menu).toContain(`label: '${HISTORY_LABELS.door}'`);
    expect(files.ai).toContain(`AI_BEFORE_LABEL = "${HISTORY_LABELS.before}";`);
    expect(files.compare).toContain(`title: '${HISTORY_LABELS.compare}',`);
    expect(files.goBack).toContain(`title: '${HISTORY_LABELS.goBack}',`);
  });

  it('says only the user goes back', () => {
    expect(checkLimits(line)).toEqual([]);
  });

  it('has no tool that changes the history', () => {
    expect(checkTools(TOOL_CATALOGUE)).toEqual([]);
  });

  describe('mutations bite', () => {
    it('a button the timeline does not show', () => {
      const changed = {
        ...files,
        goBack: files.goBack.replaceAll(HISTORY_LABELS.goBack, 'Restore this point'),
      };
      expect(checkLabels(line, changed)).toEqual([
        `"${HISTORY_LABELS.goBack}" is not shown by ${FILES.goBack}`,
      ]);
    });

    it('a quoted label no constant lists', () => {
      expect(checkLabels(`${line} "Undo yesterday"`, files)).toEqual([
        'the line quotes "Undo yesterday", which no constant lists',
      ]);
    });

    it('a line without its limits, and a tool that goes back', () => {
      expect(checkLimits('no limits here')).toEqual([
        'the line does not say who goes back',
        'the line does not keep the helper from going back',
      ]);
      expect(checkTools([...TOOL_CATALOGUE, { name: 'restore_point' }])).toEqual([
        'restore_point looks like a tool that changes the history',
      ]);
    });
  });
});
