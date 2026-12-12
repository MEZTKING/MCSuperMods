/**
 * The prompt's truth test for modpacks and the changed copy of a mod's jar (ADR 0151 R2, R3;
 * B1347; ADR 0125 D7): a sibling of `ai-prompt-truth.bring-in.test.ts`. Every label the line
 * quotes is a constant of `BRING_IN_MORE_LABELS` (or the page's name of `BRING_IN_LABELS`), and
 * each is in the source of the place that shows it (the File menu's entry and the Modpack
 * Studio's button, the review's title, Find online's chip, the page's part with its two buttons);
 * the line says only the user brings in or moves a jar, and no tool of the catalogue brings a
 * modpack in or writes, moves or puts back a jar. Each check returns what it finds false, so the
 * mutation cases prove that it bites.
 */

import { BRING_IN_LABELS, BRING_IN_MORE_LABELS, systemPrompt, TOOL_CATALOGUE } from '@msm/ai';
import { describe, expect, it } from 'vitest';
import { labelInSource, readRepoFile } from './ai-prompt-truth-sources';

const RENDERER = 'app/src/renderer/src';

/** The files the labels are shown by. */
const FILES = Object.freeze({
  menu: 'app/src/main/menu.ts',
  studio: `${RENDERER}/modpacks/ModpackStudio.tsx`,
  review: `${RENDERER}/modpacks/bring-in-modpack.ts`,
  online: `${RENDERER}/components/bring-in/OnlineSource.tsx`,
  page: `${RENDERER}/whats-in-mod/open.ts`,
  copy: `${RENDERER}/whats-in-mod/parts/changed-jar.part.tsx`,
});

type FileKey = keyof typeof FILES;
type LabelKey = keyof typeof BRING_IN_MORE_LABELS;

/** Where each label is shown. */
const LABEL_FILES: Readonly<Record<LabelKey, readonly FileKey[]>> = Object.freeze({
  modpack: ['menu', 'studio'],
  review: ['review'],
  chip: ['online'],
  copy: ['copy'],
  putIn: ['copy'],
  putBack: ['copy'],
});

/** The line of the topic. */
function lineOf(text: string): string {
  const head = `- "${BRING_IN_MORE_LABELS.modpack}"`;
  const line = text.split('\n').find((candidate) => candidate.startsWith(head));
  if (line === undefined) throw new Error(`No line starts with ${JSON.stringify(head)}.`);
  return line;
}

/** Every quoted label is a constant, and each constant is shown where the line says. */
function checkLabels(line: string, files: Readonly<Record<FileKey, string>>): string[] {
  const problems: string[] = [];
  const labels = new Set<string>([...Object.values(BRING_IN_MORE_LABELS), BRING_IN_LABELS.page]);
  for (const match of line.matchAll(/"([^"]+)"/g)) {
    const label = match[1] as string;
    if (!labels.has(label)) problems.push(`the line quotes "${label}", which no constant lists`);
  }
  if (!line.includes(`"${BRING_IN_LABELS.page}"`))
    problems.push(`the line does not quote "${BRING_IN_LABELS.page}"`);
  if (!labelInSource(files.page, BRING_IN_LABELS.page))
    problems.push(`"${BRING_IN_LABELS.page}" is not shown by ${FILES.page}`);
  for (const [key, label] of Object.entries(BRING_IN_MORE_LABELS) as [LabelKey, string][]) {
    if (!line.includes(`"${label}"`)) problems.push(`the line does not quote "${label}"`);
    for (const file of LABEL_FILES[key]) {
      if (!labelInSource(files[file], label))
        problems.push(`"${label}" is not shown by ${FILES[file]}`);
    }
  }
  return problems;
}

/** The line says who brings in or moves a jar. */
function checkLimits(line: string): string[] {
  const problems: string[] = [];
  if (!line.includes('Only the user brings in or moves a jar'))
    problems.push('the line does not say who brings in or moves a jar');
  if (!line.includes('.mrpack')) problems.push('the line does not name the .mrpack');
  return problems;
}

/** No tool of the catalogue brings a modpack in or writes, moves or puts back a jar. */
function checkTools(catalogue: readonly { name: string }[]): string[] {
  return catalogue
    .filter((entry) => /modpack|mrpack|jar|put_back|put_in|changed_copy/i.test(entry.name))
    .map((entry) => `${entry.name} looks like a tool that brings in or moves a jar`);
}

describe('the modpack and changed copy words against the code (B1347)', () => {
  const text = systemPrompt();
  const line = lineOf(text);
  const files = Object.fromEntries(
    Object.entries(FILES).map(([key, path]) => [key, readRepoFile(path)]),
  ) as Record<FileKey, string>;

  it('quotes the door, the review, the chip and the copy buttons as the app shows them', () => {
    expect(checkLabels(line, files)).toEqual([]);
  });

  it('matches the constants in their sources', () => {
    expect(files.menu).toContain(`label: '${BRING_IN_MORE_LABELS.modpack}'`);
    expect(files.review).toContain(`MODPACK_REVIEW_TITLE = '${BRING_IN_MORE_LABELS.review}';`);
    expect(files.online).toContain(`label: '${BRING_IN_MORE_LABELS.chip}'`);
    expect(files.copy).toContain(`MAKE_CHANGED_COPY = '${BRING_IN_MORE_LABELS.copy}';`);
  });

  it('says only the user brings in or moves a jar, and names the .mrpack', () => {
    expect(checkLimits(line)).toEqual([]);
  });

  it('has no tool that brings a modpack in or moves a jar', () => {
    expect(checkTools(TOOL_CATALOGUE)).toEqual([]);
  });

  describe('mutations bite', () => {
    it('a button the page does not show', () => {
      const changed = {
        ...files,
        copy: files.copy.replaceAll(BRING_IN_MORE_LABELS.putBack, 'Undo the copy'),
      };
      expect(checkLabels(line, changed)).toEqual([
        `"${BRING_IN_MORE_LABELS.putBack}" is not shown by ${FILES.copy}`,
      ]);
    });

    it('a quoted label no constant lists', () => {
      expect(checkLabels(`${line} "Install the modpack"`, files)).toEqual([
        'the line quotes "Install the modpack", which no constant lists',
      ]);
    });

    it('a line without its limits, and a tool that writes a jar', () => {
      expect(checkLimits('no limits here')).toEqual([
        'the line does not say who brings in or moves a jar',
        'the line does not name the .mrpack',
      ]);
      expect(checkTools([...TOOL_CATALOGUE, { name: 'write_changed_jar' }])).toEqual([
        'write_changed_jar looks like a tool that brings in or moves a jar',
      ]);
    });
  });
});
