/**
 * The prompt's truth test for Change something in Minecraft (ADR 0150 D11, B1232; ADR 0125 D7): a
 * sibling of `ai-prompt-truth.upgrade.test.ts`. Every label the line quotes is a constant of
 * `CHANGE_MINECRAFT_LABELS`, and each is in the source of the component that shows it; the tool
 * it names is a proposal of the catalogue, listed with the others; the prompt names no file of
 * Minecraft's (the listing is never sent). Each check returns what it finds false, so the
 * mutation cases prove that it bites.
 */

import { CHANGE_MINECRAFT_LABELS, systemPrompt, TOOL_CATALOGUE } from '@msm/ai';
import { describe, expect, it } from 'vitest';
import { labelInSource, readRepoFile } from './ai-prompt-truth-sources';

const RENDERER = 'app/src/renderer/src';

/** The files the labels are shown by. */
const FILES = Object.freeze({
  tile: `${RENDERER}/components/home/change-minecraft-tile.ts`,
  dialog: `${RENDERER}/components/minecraft-files/MinecraftFilesDialog.tsx`,
});

type FileKey = keyof typeof FILES;
type LabelKey = keyof typeof CHANGE_MINECRAFT_LABELS;

/** Where each label is shown. */
const LABEL_FILES: Readonly<Record<LabelKey, FileKey>> = Object.freeze({
  picker: 'tile',
  startFrom: 'dialog',
  change: 'dialog',
});

/** The tool the line names. */
const TOOL = 'minecraft_file';

/** The line of the topic. */
function lineOf(text: string): string {
  const head = `- "${CHANGE_MINECRAFT_LABELS.picker}" lists`;
  const line = text.split('\n').find((candidate) => candidate.startsWith(head));
  if (line === undefined) throw new Error(`No line starts with ${JSON.stringify(head)}.`);
  return line;
}

/** Every quoted label is a constant, and each constant is shown by its component. */
function checkLabels(line: string, files: Readonly<Record<FileKey, string>>): string[] {
  const problems: string[] = [];
  const labels = new Set<string>(Object.values(CHANGE_MINECRAFT_LABELS));
  for (const match of line.matchAll(/"([^"]+)"/g)) {
    const label = match[1] as string;
    if (!labels.has(label)) problems.push(`the line quotes "${label}", which no constant lists`);
  }
  for (const [key, label] of Object.entries(CHANGE_MINECRAFT_LABELS) as [LabelKey, string][]) {
    if (!line.includes(`"${label}"`)) problems.push(`the line does not quote "${label}"`);
    const file = LABEL_FILES[key];
    if (!labelInSource(files[file], label))
      problems.push(`"${label}" is not shown by ${FILES[file]}`);
  }
  return problems;
}

/** The tool is a proposal of the catalogue, named by the line and in the list of proposals. */
function checkTool(text: string, line: string): string[] {
  const problems: string[] = [];
  const tool = TOOL_CATALOGUE.find((entry) => entry.name === TOOL);
  if (tool === undefined) problems.push(`${TOOL} is not a tool of the catalogue`);
  else if (tool.group !== 'propose') problems.push(`${TOOL} is not a proposal`);
  if (!line.includes(TOOL)) problems.push(`the line does not name ${TOOL}`);
  const proposals = TOOL_CATALOGUE.filter((entry) => entry.group === 'propose').map((t) => t.name);
  const list = /Proposals \(([^)]*)\)/.exec(text)?.[1] ?? '';
  for (const name of proposals) {
    if (!list.split(', ').includes(name)) problems.push(`the list of proposals leaves out ${name}`);
  }
  return problems;
}

/** No path of Minecraft's files is in the prompt: the picker's listing never goes to the model. */
function checkNoListing(text: string): string[] {
  return [...text.matchAll(/\b(?:assets|data)\/minecraft\/[a-z0-9_./-]+/g)].map(
    (match) => `the prompt names ${match[0]}`,
  );
}

describe('the Change something in Minecraft words against the code (B1232)', () => {
  const text = systemPrompt();
  const line = lineOf(text);
  const files = Object.fromEntries(
    Object.entries(FILES).map(([key, path]) => [key, readRepoFile(path)]),
  ) as Record<FileKey, string>;

  it('quotes the picker and its two ways in as the app shows them', () => {
    expect(checkLabels(line, files)).toEqual([]);
  });

  it('names minecraft_file, a proposal listed with the others', () => {
    expect(checkTool(text, line)).toEqual([]);
  });

  it('sends no path of Minecraft files', () => {
    expect(checkNoListing(text)).toEqual([]);
  });

  describe('mutations bite', () => {
    it('a label the dialog does not show', () => {
      const changed = { ...files, dialog: files.dialog.replaceAll('Start from this…', 'Copy it') };
      expect(checkLabels(line, changed)).toEqual([
        `"Start from this…" is not shown by ${FILES.dialog}`,
      ]);
    });

    it('a quoted label no constant lists', () => {
      expect(checkLabels(`${line} "Copy all"`, files)).toEqual([
        'the line quotes "Copy all", which no constant lists',
      ]);
    });

    it('the tool left out of the line or the list', () => {
      expect(checkTool(text.replace(', minecraft_file)', ')'), 'no tool here')).toEqual([
        'the line does not name minecraft_file',
        'the list of proposals leaves out minecraft_file',
      ]);
    });

    it('a path of Minecraft files in the prompt', () => {
      expect(checkNoListing(`${text} assets/minecraft/textures/block/stone.png`)).toEqual([
        'the prompt names assets/minecraft/textures/block/stone.png',
      ]);
    });
  });
});
