/**
 * The prompt's truth test for working together (ADR 0162 D12, B1484; ADR 0125 D7): a sibling of
 * `ai-prompt-truth.history.test.ts`. Every label the line quotes is a constant of
 * `TOGETHER_LABELS`, each is shown by the File menu and the palette; the line names the context's
 * line, which `projectContextBlock` writes only while the mod is shared and which the app fills
 * from the session and the presence (`ai/project-context.ts`, `ai-controller.ts`); no tool of the catalogue invites,
 * lets in or sends out anyone, and the line says the helper never invites. Each check returns
 * what it finds false, so the mutation cases prove that it bites.
 */

import { projectContextBlock, systemPrompt, TOGETHER_LABELS, TOOL_CATALOGUE } from '@msm/ai';
import { describe, expect, it } from 'vitest';
import { labelInSource, readRepoFile } from './ai-prompt-truth-sources';

/** The files the labels are shown by. */
const FILES = Object.freeze({
  menu: 'app/src/main/menu.ts',
  commands: 'app/src/renderer/src/commands/built-in-commands.ts',
  context: 'app/src/renderer/src/ai/project-context.ts',
  controller: 'app/src/renderer/src/components/ai/ai-controller.ts',
});

type FileKey = keyof typeof FILES;

/** The context's line, as the prompt names it. */
const CONTEXT_LINE = 'Working together';

/** The line of the topic. */
function lineOf(text: string): string {
  const head = `- "${TOGETHER_LABELS.door}"`;
  const line = text.split('\n').find((candidate) => candidate.startsWith(head));
  if (line === undefined) throw new Error(`No line starts with ${JSON.stringify(head)}.`);
  return line;
}

/** Every quoted label is a constant, and each constant is shown by the menu and the palette. */
function checkLabels(line: string, files: Readonly<Record<FileKey, string>>): string[] {
  const problems: string[] = [];
  const labels = new Set<string>(Object.values(TOGETHER_LABELS));
  for (const match of line.matchAll(/"([^"]+)"/g)) {
    const label = match[1] as string;
    if (!labels.has(label)) problems.push(`the line quotes "${label}", which no constant lists`);
  }
  for (const label of Object.values(TOGETHER_LABELS)) {
    if (!line.includes(`"${label}"`)) problems.push(`the line does not quote "${label}"`);
    for (const file of ['menu', 'commands'] as const) {
      if (!labelInSource(files[file], label))
        problems.push(`"${label}" is not shown by ${FILES[file]}`);
    }
  }
  return problems;
}

/** The line names the context's line and keeps the helper from inviting anyone. */
function checkLimits(line: string): string[] {
  const problems: string[] = [];
  if (!line.includes(`context's ${CONTEXT_LINE} line`))
    problems.push('the line does not name the context line');
  if (!line.includes('Only the user invites')) problems.push('the line does not say who invites');
  if (!line.includes('never invite anyone'))
    problems.push('the line does not keep the helper from inviting');
  return problems;
}

/** No tool of the catalogue shares the mod or lets anyone in. */
function checkTools(catalogue: readonly { name: string }[]): string[] {
  return catalogue
    .filter((entry) => /invite|together|share|join|guest|send_out/i.test(entry.name))
    .map((entry) => `${entry.name} looks like a tool that shares the mod`);
}

/** The context block of a mod, shared as `together` says. */
function blockWith(together?: Parameters<typeof projectContextBlock>[0]['together']): string {
  return projectContextBlock({
    targetId: 'mc-26.4',
    mcVersion: '26.4',
    namespaces: ['demo'],
    kindCounts: { 'msm:item': 1 },
    hasModElement: true,
    pendingSummary: '',
    ...(together === undefined ? {} : { together }),
  });
}

describe('the working together words against the code (B1484)', () => {
  const line = lineOf(systemPrompt());
  const files = Object.fromEntries(
    Object.entries(FILES).map(([key, path]) => [key, readRepoFile(path)]),
  ) as Record<FileKey, string>;

  it('quotes the doors as the File menu and the palette show them', () => {
    expect(checkLabels(line, files)).toEqual([]);
    expect(files.menu).toContain(`label: '${TOGETHER_LABELS.door}'`);
    expect(files.menu).toContain(`label: '${TOGETHER_LABELS.join}'`);
  });

  it('names the context line and says only the user invites', () => {
    expect(checkLimits(line)).toEqual([]);
  });

  it('has no tool that shares the mod', () => {
    expect(checkTools(TOOL_CATALOGUE)).toEqual([]);
  });

  it('writes the context line only while the mod is shared, with whom', () => {
    expect(blockWith()).not.toContain(CONTEXT_LINE);
    expect(blockWith({ role: 'host', others: ['Ann', 'Ben'] })).toContain(
      "Working together: the user's mod; others here: Ann, Ben",
    );
    expect(blockWith({ role: 'host', others: [] })).toContain(
      "Working together: the user's mod; others here: none",
    );
    expect(blockWith({ role: 'guest', host: 'Ann', others: ['Ben'] })).toContain(
      "Working together: Ann's mod; others here: Ben",
    );
    // The app fills it from the session and the presence.
    expect(files.context).toContain('session.together?.role');
    expect(files.context).toContain('extras.people');
    expect(files.controller).toContain('activePresence()?.people()');
  });

  describe('mutations bite', () => {
    it('a door the menu does not show', () => {
      const changed = { ...files, menu: files.menu.replaceAll(TOGETHER_LABELS.join, 'Join…') };
      expect(checkLabels(line, changed)).toEqual([
        `"${TOGETHER_LABELS.join}" is not shown by ${FILES.menu}`,
      ]);
    });

    it('a quoted label no constant lists', () => {
      expect(checkLabels(`${line} "Invite someone"`, files)).toEqual([
        'the line quotes "Invite someone", which no constant lists',
      ]);
    });

    it('a line without its limits, and a tool that invites', () => {
      expect(checkLimits('no limits here')).toEqual([
        'the line does not name the context line',
        'the line does not say who invites',
        'the line does not keep the helper from inviting',
      ]);
      expect(checkTools([...TOOL_CATALOGUE, { name: 'invite_friend' }])).toEqual([
        'invite_friend looks like a tool that shares the mod',
      ]);
    });
  });
});
