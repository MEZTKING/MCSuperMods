/**
 * The prompt's truth test for Export for Bedrock (ADR 0155 D15, B1316; ADR 0125 D7): a sibling of
 * `ai-prompt-truth.minecraft-files.test.ts`. Every label the line quotes is a constant of
 * `BEDROCK_EXPORT_LABELS`, and each is in the source of the place that shows it (the menu and the
 * toolbar's entry, the dialog's card and list, the Studio's tab); the tool it names is a read-only
 * tool of the catalogue; the line says only the user exports, and no proposal exports. Each check
 * returns what it finds false, so the mutation cases prove that it bites.
 */

import { BEDROCK_EXPORT_LABELS, systemPrompt, TOOL_CATALOGUE } from '@msm/ai';
import { describe, expect, it } from 'vitest';
import { labelInSource, readRepoFile } from './ai-prompt-truth-sources';

const RENDERER = 'app/src/renderer/src';

/** The files the labels are shown by. */
const FILES = Object.freeze({
  menu: 'app/src/main/menu.ts',
  toolbar: `${RENDERER}/components/Toolbar.tsx`,
  dialog: `${RENDERER}/components/bedrock-export/export-bedrock-model.ts`,
  tab: `${RENDERER}/components/bedrock-export/on-bedrock-model.ts`,
});

type FileKey = keyof typeof FILES;
type LabelKey = keyof typeof BEDROCK_EXPORT_LABELS;

/** Where each label is shown (the door in the menu bar and in the toolbar's More, Export). */
const LABEL_FILES: Readonly<Record<LabelKey, readonly FileKey[]>> = Object.freeze({
  door: ['menu', 'toolbar'],
  card: ['dialog'],
  leftOut: ['dialog'],
  tab: ['tab'],
});

/** The tool the line names. */
const TOOL = 'bedrock_check';

/** The line of the topic. */
function lineOf(text: string): string {
  const head = `- "${BEDROCK_EXPORT_LABELS.door}"`;
  const line = text.split('\n').find((candidate) => candidate.startsWith(head));
  if (line === undefined) throw new Error(`No line starts with ${JSON.stringify(head)}.`);
  return line;
}

/** Every quoted label is a constant, and each constant is shown where the line says. */
function checkLabels(line: string, files: Readonly<Record<FileKey, string>>): string[] {
  const problems: string[] = [];
  const labels = new Set<string>(Object.values(BEDROCK_EXPORT_LABELS));
  for (const match of line.matchAll(/"([^"]+)"/g)) {
    const label = match[1] as string;
    if (!labels.has(label)) problems.push(`the line quotes "${label}", which no constant lists`);
  }
  for (const [key, label] of Object.entries(BEDROCK_EXPORT_LABELS) as [LabelKey, string][]) {
    if (!line.includes(`"${label}"`)) problems.push(`the line does not quote "${label}"`);
    for (const file of LABEL_FILES[key]) {
      if (!labelInSource(files[file], label))
        problems.push(`"${label}" is not shown by ${FILES[file]}`);
    }
  }
  return problems;
}

/** The tool is read-only and named by the line; no tool exports, and the line says so. */
function checkTool(line: string, catalogue: readonly { name: string; group: string }[]): string[] {
  const problems: string[] = [];
  const tool = catalogue.find((entry) => entry.name === TOOL);
  if (tool === undefined) problems.push(`${TOOL} is not a tool of the catalogue`);
  else if (tool.group !== 'read') problems.push(`${TOOL} is not read-only`);
  if (!line.includes(TOOL)) problems.push(`the line does not name ${TOOL}`);
  if (!line.includes('only the user exports')) problems.push('the line does not say who exports');
  for (const entry of catalogue) {
    if (/export/i.test(entry.name)) problems.push(`${entry.name} looks like a tool that exports`);
  }
  return problems;
}

describe('the Export for Bedrock words against the code (B1316)', () => {
  const text = systemPrompt();
  const line = lineOf(text);
  const files = Object.fromEntries(
    Object.entries(FILES).map(([key, path]) => [key, readRepoFile(path)]),
  ) as Record<FileKey, string>;

  it('quotes the door, the card, the list and the tab as the app shows them', () => {
    expect(checkLabels(line, files)).toEqual([]);
  });

  it('names bedrock_check, a read-only tool, and says only the user exports', () => {
    expect(checkTool(line, TOOL_CATALOGUE)).toEqual([]);
  });

  describe('mutations bite', () => {
    it('a label the dialog does not show', () => {
      const changed = {
        ...files,
        dialog: files.dialog.replaceAll('What Bedrock gets', 'On Bedrock you get'),
      };
      expect(checkLabels(line, changed)).toEqual([
        `"What Bedrock gets" is not shown by ${FILES.dialog}`,
      ]);
    });

    it('a quoted label no constant lists', () => {
      expect(checkLabels(`${line} "Export to Bedrock"`, files)).toEqual([
        'the line quotes "Export to Bedrock", which no constant lists',
      ]);
    });

    it('the tool made a proposal, left out of the line, or one that exports', () => {
      const catalogue = TOOL_CATALOGUE.map((entry) =>
        entry.name === TOOL ? { ...entry, group: 'propose' } : entry,
      );
      expect(
        checkTool('no tool here', [...catalogue, { name: 'export_addon', group: 'propose' }]),
      ).toEqual([
        `${TOOL} is not read-only`,
        `the line does not name ${TOOL}`,
        'the line does not say who exports',
        'export_addon looks like a tool that exports',
      ]);
    });
  });
});
