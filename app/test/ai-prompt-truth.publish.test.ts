/**
 * The prompt's truth test for Publish to Modrinth (ADR 0152 D16, B1269; ADR 0125 D7): a sibling of
 * `ai-prompt-truth.bedrock.test.ts`. Every label the line quotes is a constant of
 * `PUBLISH_LABELS`, each is the dialog's own constant or shown in the source of its place (the
 * File menu's Export entry and the command's title, the Settings page, the check step's question,
 * the send step's button); no tool of the catalogue publishes or touches the token, and the line
 * says only the user publishes and that the helper never asks for or reads the token. Each check
 * returns what it finds false, so the mutation cases prove that it bites.
 */

import { PUBLISH_LABELS, systemPrompt, TOOL_CATALOGUE } from '@msm/ai';
import { describe, expect, it } from 'vitest';
import { labelInSource, readRepoFile } from './ai-prompt-truth-sources';

const RENDERER = 'app/src/renderer/src';

/** The files the labels are shown by. */
const FILES = Object.freeze({
  menu: 'app/src/main/menu.ts',
  commands: `${RENDERER}/commands/built-in-commands.ts`,
  settings: `${RENDERER}/components/SettingsDialog.tsx`,
  question: `${RENDERER}/publish/checks-ai.ts`,
  words: `${RENDERER}/components/publish/publish-words.ts`,
});

type FileKey = keyof typeof FILES;
type LabelKey = keyof typeof PUBLISH_LABELS;

/** Where each label is shown. */
const LABEL_FILES: Readonly<Record<LabelKey, readonly FileKey[]>> = Object.freeze({
  door: ['menu', 'commands'],
  settings: ['settings'],
  aiQuestion: ['question'],
  publish: ['words'],
});

/** The line of the topic. */
function lineOf(text: string): string {
  const head = `- "${PUBLISH_LABELS.door}"`;
  const line = text.split('\n').find((candidate) => candidate.startsWith(head));
  if (line === undefined) throw new Error(`No line starts with ${JSON.stringify(head)}.`);
  return line;
}

/** Every quoted label is a constant, and each constant is shown where the line says. */
function checkLabels(line: string, files: Readonly<Record<FileKey, string>>): string[] {
  const problems: string[] = [];
  const labels = new Set<string>(Object.values(PUBLISH_LABELS));
  for (const match of line.matchAll(/"([^"]+)"/g)) {
    const label = match[1] as string;
    if (!labels.has(label)) problems.push(`the line quotes "${label}", which no constant lists`);
  }
  for (const [key, label] of Object.entries(PUBLISH_LABELS) as [LabelKey, string][]) {
    if (!line.includes(`"${label}"`)) problems.push(`the line does not quote "${label}"`);
    for (const file of LABEL_FILES[key]) {
      if (!labelInSource(files[file], label))
        problems.push(`"${label}" is not shown by ${FILES[file]}`);
    }
  }
  return problems;
}

/** The line says who publishes and keeps the helper away from the token. */
function checkLimits(line: string): string[] {
  const problems: string[] = [];
  if (!line.includes('Only the user publishes'))
    problems.push('the line does not say who publishes');
  if (!line.includes('never ask for or read the token'))
    problems.push('the line does not keep the helper from the token');
  return problems;
}

/** No tool of the catalogue publishes, uploads or touches the token. */
function checkTools(catalogue: readonly { name: string }[]): string[] {
  return catalogue
    .filter((entry) => /publish|modrinth|upload|token/i.test(entry.name))
    .map((entry) => `${entry.name} looks like a tool that publishes or reads the token`);
}

describe('the Publish to Modrinth words against the code (B1269)', () => {
  const text = systemPrompt();
  const line = lineOf(text);
  const files = Object.fromEntries(
    Object.entries(FILES).map(([key, path]) => [key, readRepoFile(path)]),
  ) as Record<FileKey, string>;

  it('quotes the door, the Settings page, the AI question and the button as the app shows them', () => {
    expect(checkLabels(line, files)).toEqual([]);
  });

  it('matches the dialog’s own constants in their sources', () => {
    expect(files.words).toContain(`title: '${PUBLISH_LABELS.door.replace('…', '')}',`);
    expect(files.words).toContain(`publish: '${PUBLISH_LABELS.publish}',`);
    expect(files.question).toContain(`AI_QUESTION = '${PUBLISH_LABELS.aiQuestion}';`);
  });

  it('says only the user publishes, and the helper never asks for or reads the token', () => {
    expect(checkLimits(line)).toEqual([]);
  });

  it('has no tool that publishes or reads the token', () => {
    expect(checkTools(TOOL_CATALOGUE)).toEqual([]);
  });

  describe('mutations bite', () => {
    it('a question the check step does not ask', () => {
      const changed = {
        ...files,
        question: files.question.replaceAll(PUBLISH_LABELS.aiQuestion, 'Did AI make this mod?'),
      };
      expect(checkLabels(line, changed)).toEqual([
        `"${PUBLISH_LABELS.aiQuestion}" is not shown by ${FILES.question}`,
      ]);
    });

    it('a quoted label no constant lists', () => {
      expect(checkLabels(`${line} "Upload to Modrinth"`, files)).toEqual([
        'the line quotes "Upload to Modrinth", which no constant lists',
      ]);
    });

    it('a line without its limits, and a tool that publishes', () => {
      expect(checkLimits('no limits here')).toEqual([
        'the line does not say who publishes',
        'the line does not keep the helper from the token',
      ]);
      expect(checkTools([...TOOL_CATALOGUE, { name: 'publish_to_modrinth' }])).toEqual([
        'publish_to_modrinth looks like a tool that publishes or reads the token',
      ]);
    });
  });
});
