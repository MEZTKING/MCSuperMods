/**
 * The prompt's truth test for the catalogue's templates (ADR 0161 D10, B1463; ADR 0125 D7): a
 * sibling of `ai-prompt-truth.performance.test.ts`. The line's labels are text (the prompt is in
 * the window's first paint, so no constant carries them); every label it quotes is one of the two
 * below, and each is in Get more's words (`TEMPLATE_CATALOGUE_WORDS`) and shown by its Templates
 * tab; the tool it names is a read-only tool of the catalogue that says it
 * gives nothing while the catalogue is not open and never adds a template, and no tool of the
 * catalogue gets, keeps or adds one; the line leaves adding to the user. Each check returns what
 * it finds false, so the mutation cases prove that it bites.
 */

import { systemPrompt, TOOL_CATALOGUE } from '@msm/ai';
import { describe, expect, it } from 'vitest';
import { labelInSource, readRepoFile } from './ai-prompt-truth-sources';

const PLUGINS = 'app/src/renderer/src/components/plugins';

/** The files the labels are shown by. */
const FILES = Object.freeze({
  words: `${PLUGINS}/template-catalogue.ts`,
  tab: `${PLUGINS}/GetMore.tsx`,
  page: `${PLUGINS}/TemplatePage.tsx`,
});

type FileKey = keyof typeof FILES;
/** The labels the line quotes, as Get more shows them. */
const LABELS = Object.freeze({ tab: 'Templates', seeIt: 'See it' } as const);

type LabelKey = keyof typeof LABELS;

/** Where each label is written. */
const LABEL_FILES: Readonly<Record<LabelKey, readonly FileKey[]>> = Object.freeze({
  tab: ['words', 'tab'],
  seeIt: ['words'],
});

/** Each label's key in Get more's words (`TEMPLATE_CATALOGUE_WORDS`), read from the source. */
const SHOWN_AS: Readonly<Record<LabelKey, string>> = Object.freeze({
  tab: 'templates',
  seeIt: 'seeIt',
});

/** The tool the line names. */
const TOOL = 'find_template';

const HEAD = '- Templates others share:';

/** The line of the topic. */
function lineOf(text: string): string {
  const line = text.split('\n').find((candidate) => candidate.startsWith(HEAD));
  if (line === undefined) throw new Error(`No line starts with ${JSON.stringify(HEAD)}.`);
  return line;
}

/** Every quoted label is one of {@link LABELS}, and each is written where Get more says it. */
function checkLabels(line: string, files: Readonly<Record<FileKey, string>>): string[] {
  const problems: string[] = [];
  const labels = new Set<string>(Object.values(LABELS));
  for (const match of line.matchAll(/"([^"]+)"/g)) {
    const label = match[1] as string;
    if (!labels.has(label))
      problems.push(`the line quotes "${label}", which Get more does not say`);
  }
  for (const [key, label] of Object.entries(LABELS) as [LabelKey, string][]) {
    if (!line.includes(`"${label}"`)) problems.push(`the line does not quote "${label}"`);
    for (const file of LABEL_FILES[key]) {
      if (!labelInSource(files[file], label))
        problems.push(`"${label}" is not shown by ${FILES[file]}`);
    }
  }
  return problems;
}

/** The line names the tool, which reads only; no tool gets, keeps or adds a template. */
function checkTool(
  line: string,
  catalogue: readonly { name: string; group: string; description: string }[],
): string[] {
  const problems: string[] = [];
  if (!line.includes(TOOL)) problems.push(`the line does not name ${TOOL}`);
  const tool = catalogue.find((entry) => entry.name === TOOL);
  if (tool === undefined) problems.push(`${TOOL} is not a tool of the catalogue`);
  else {
    if (tool.group !== 'read') problems.push(`${TOOL} is not a read-only tool`);
    if (!tool.description.includes('Nothing while the catalogue is not open'))
      problems.push(`${TOOL} does not say it gives nothing while the catalogue is not open`);
    if (!tool.description.includes('Never adds one'))
      problems.push(`${TOOL} does not say it never adds a template`);
  }
  for (const entry of catalogue) {
    if (
      /(add|get|keep|install|download)_?(a_)?templates?|templates?_(add|get|keep|install)/i.test(
        entry.name,
      )
    )
      problems.push(`${entry.name} looks like a tool that gets or adds a template`);
  }
  return problems;
}

/** The line leaves adding to the user. */
function checkLimits(line: string): string[] {
  return line.includes('Only the user adds one.')
    ? []
    : ['the line does not leave adding a template to the user'];
}

describe('the templates line against the code (B1463)', () => {
  const text = systemPrompt();
  const line = lineOf(text);
  const files = Object.fromEntries(
    Object.entries(FILES).map(([key, path]) => [key, readRepoFile(path)]),
  ) as Record<FileKey, string>;

  it('quotes Get more’s Templates tab and See it as the app says them', () => {
    expect(checkLabels(line, files)).toEqual([]);
    for (const [key, label] of Object.entries(LABELS) as [LabelKey, string][]) {
      expect(files.words).toContain(`  ${SHOWN_AS[key]}: '${label}',`);
    }
    expect(files.page).toContain('TEMPLATE_CATALOGUE_WORDS as WORDS');
    expect(files.page).toContain('title={WORDS.seeIt}');
  });

  it('names the read-only tool, and no tool gets or adds a template', () => {
    expect(checkTool(line, TOOL_CATALOGUE)).toEqual([]);
  });

  it('leaves adding to the user, within the prompt’s budget', () => {
    expect(checkLimits(line)).toEqual([]);
    expect(text.length).toBeLessThanOrEqual(110_400);
    // ADR 0161 D10's share: at most 250 characters for the line.
    expect(line.length + 1).toBeLessThanOrEqual(250);
  });

  describe('mutations bite', () => {
    it('a label Get more no longer says', () => {
      const changed = { ...files, words: files.words.replaceAll("'See it'", "'Look at it'") };
      expect(checkLabels(line, changed)).toEqual([`"See it" is not shown by ${FILES.words}`]);
    });

    it('a quoted label Get more does not say', () => {
      expect(checkLabels(`${line} "Add to my mod"`, files)).toEqual([
        'the line quotes "Add to my mod", which Get more does not say',
      ]);
    });

    it('a line without its limit, and a tool that adds', () => {
      expect(checkLimits('no limits here')).toEqual([
        'the line does not leave adding a template to the user',
      ]);
      expect(
        checkTool(line, [
          ...TOOL_CATALOGUE,
          { name: 'add_template', group: 'propose', description: '' },
        ]),
      ).toEqual(['add_template looks like a tool that gets or adds a template']);
    });
  });
});
