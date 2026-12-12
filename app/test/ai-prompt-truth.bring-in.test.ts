/**
 * The prompt's truth test for Bring in a pack or mod (ADR 0151 D16, B1255; ADR 0125 D7): a sibling
 * of `ai-prompt-truth.bedrock.test.ts`. Every label the line quotes is a constant of
 * `BRING_IN_LABELS`, and each is in the source of the place that shows it (the File menu's entry,
 * the dialog's four sources, the fourth since B1257, the page's name, the page's add-on button);
 * the tool it names is a read-only tool of the catalogue; the line says only the user brings one
 * in, a Bedrock pack among what comes in (B1260, B1347) and CurseForge's files downloaded on its
 * site (B1257's sentence, B1347), and no tool brings anything in, searches online or downloads. Each check returns what it finds false, so the
 * mutation cases prove that it bites.
 */

import { BRING_IN_LABELS, systemPrompt, TOOL_CATALOGUE } from '@msm/ai';
import { describe, expect, it } from 'vitest';
import { labelInSource, readRepoFile } from './ai-prompt-truth-sources';

const RENDERER = 'app/src/renderer/src';

/** The files the labels are shown by. */
const FILES = Object.freeze({
  menu: 'app/src/main/menu.ts',
  dialog: `${RENDERER}/components/bring-in/BringInDialog.tsx`,
  file: `${RENDERER}/components/bring-in/FileSource.tsx`,
  page: `${RENDERER}/whats-in-mod/open.ts`,
  addOn: `${RENDERER}/bring-in/add-on.ts`,
});

type FileKey = keyof typeof FILES;

/** The dialog's four sources, in its order. */
const SOURCES = BRING_IN_LABELS.sources as readonly [string, string, string, string];

/** Where each label is shown. */
const LABEL_FILES: readonly (readonly [string, FileKey])[] = Object.freeze([
  [BRING_IN_LABELS.door, 'menu'],
  [SOURCES[0], 'file'],
  [SOURCES[1], 'dialog'],
  [SOURCES[2], 'dialog'],
  [SOURCES[3], 'dialog'],
  [BRING_IN_LABELS.page, 'page'],
  [BRING_IN_LABELS.addOn, 'addOn'],
]);

/** The tool the line names. */
const TOOL = 'whats_in_mod';

/** The line of the topic. */
function lineOf(text: string): string {
  const head = `- "${BRING_IN_LABELS.door}"`;
  const line = text.split('\n').find((candidate) => candidate.startsWith(head));
  if (line === undefined) throw new Error(`No line starts with ${JSON.stringify(head)}.`);
  return line;
}

/** Every quoted label is a constant, and each constant is shown where the line says. */
function checkLabels(line: string, files: Readonly<Record<FileKey, string>>): string[] {
  const problems: string[] = [];
  const labels = new Set<string>(LABEL_FILES.map(([label]) => label));
  for (const match of line.matchAll(/"([^"]+)"/g)) {
    const label = match[1] as string;
    if (!labels.has(label)) problems.push(`the line quotes "${label}", which no constant lists`);
  }
  for (const [label, file] of LABEL_FILES) {
    if (!line.includes(`"${label}"`)) problems.push(`the line does not quote "${label}"`);
    if (!labelInSource(files[file], label))
      problems.push(`"${label}" is not shown by ${FILES[file]}`);
  }
  return problems;
}

/** The tool is read-only and named by the line; no tool brings in, searches online or downloads. */
function checkTool(line: string, catalogue: readonly { name: string; group: string }[]): string[] {
  const problems: string[] = [];
  const tool = catalogue.find((entry) => entry.name === TOOL);
  if (tool === undefined) problems.push(`${TOOL} is not a tool of the catalogue`);
  else if (tool.group !== 'read') problems.push(`${TOOL} is not read-only`);
  if (!line.includes(TOOL)) problems.push(`the line does not name ${TOOL}`);
  if (!line.includes('only the user brings one in')) {
    problems.push('the line does not say who brings one in');
  }
  for (const entry of catalogue) {
    if (/bring|import|download|modrinth|online/i.test(entry.name)) {
      problems.push(`${entry.name} looks like a tool that brings things in`);
    }
  }
  return problems;
}

/** The line names a Bedrock pack and CurseForge's answer, each where the code says so. */
function checkMore(line: string, files: Readonly<Record<FileKey, string>>): string[] {
  const problems: string[] = [];
  if (!line.includes('Bedrock pack')) problems.push('the line does not name a Bedrock pack');
  if (!line.includes("CurseForge's rules forbid apps keeping its files")) {
    problems.push("the line does not say why CurseForge's files are not fetched");
  }
  if (!files.dialog.includes('CurseForge’s rules for apps don’t allow keeping files')) {
    problems.push(`${FILES.dialog} no longer says why CurseForge is not searched`);
  }
  return problems;
}

describe('the Bring in a pack or mod words against the code (B1255)', () => {
  const text = systemPrompt();
  const line = lineOf(text);
  const files = Object.fromEntries(
    Object.entries(FILES).map(([key, path]) => [key, readRepoFile(path)]),
  ) as Record<FileKey, string>;

  it('quotes the door, its sources, the page and the add-on button as the app shows them', () => {
    expect(checkLabels(line, files)).toEqual([]);
  });

  it('names whats_in_mod, a read-only tool, and says only the user brings one in', () => {
    expect(checkTool(line, TOOL_CATALOGUE)).toEqual([]);
  });

  it('names a Bedrock pack and why CurseForge files are downloaded on its site (B1347)', () => {
    expect(checkMore(line, files)).toEqual([]);
  });

  describe('mutations bite', () => {
    it('a label the page does not show', () => {
      const changed = {
        ...files,
        page: files.page.replaceAll('What this mod does', 'About this mod'),
      };
      expect(checkLabels(line, changed)).toEqual([
        `"What this mod does" is not shown by ${FILES.page}`,
      ]);
    });

    it('a quoted label no constant lists', () => {
      expect(checkLabels(`${line} "Import a mod"`, files)).toEqual([
        'the line quotes "Import a mod", which no constant lists',
      ]);
    });

    it('a line without Bedrock or CurseForge, and a dialog without its sentence', () => {
      const changed = { ...files, dialog: files.dialog.replaceAll('CurseForge’s rules', 'Rules') };
      expect(checkMore('no words here', changed)).toEqual([
        'the line does not name a Bedrock pack',
        "the line does not say why CurseForge's files are not fetched",
        `${FILES.dialog} no longer says why CurseForge is not searched`,
      ]);
    });

    it('the tool made a proposal, left out of the line, or one that downloads', () => {
      const catalogue = TOOL_CATALOGUE.map((entry) =>
        entry.name === TOOL ? { ...entry, group: 'propose' } : entry,
      );
      expect(
        checkTool('no tool here', [...catalogue, { name: 'download_mod', group: 'propose' }]),
      ).toEqual([
        `${TOOL} is not read-only`,
        `the line does not name ${TOOL}`,
        'the line does not say who brings one in',
        'download_mod looks like a tool that brings things in',
      ]);
    });
  });
});
