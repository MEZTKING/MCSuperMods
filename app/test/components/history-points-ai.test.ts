/**
 * The AI helper's Apply asks for a point first (ADR 0153 D3; B1277): the session makes it from
 * the `history` option (`test/session/history-points.test.ts`); here, that Apply passes it.
 */

import { describe, expect, it } from 'vitest';
import type { ChangeItem } from '../../src/renderer/src/changeset/changeset';
import { AI_BEFORE_LABEL, AiController } from '../../src/renderer/src/components/ai/ai-controller';
import type {
  ApplyChangesetOptions,
  ProjectSession,
} from '../../src/renderer/src/session/project-session';
import { useAiStore } from '../../src/renderer/src/store/ai-store';

describe("the AI helper's Apply", () => {
  it("asks for a point before the helper's changes", async () => {
    useAiStore.setState({ conversations: {} });
    const calls: { label: string; options: ApplyChangesetOptions | undefined }[] = [];
    const session = {
      snapshot: {
        root: '/mods/ruby',
        project: {
          formatVersion: 1,
          name: 'Ruby',
          namespaces: [],
          targets: [],
          plugins: [],
          settings: {},
        },
      },
      referencesForRename: () => [],
      applyChangeset: async (
        _items: readonly ChangeItem[],
        label: string,
        options?: ApplyChangesetOptions,
      ) => {
        calls.push({ label, options });
        return { applied: [], skipped: [], written: [] };
      },
    } as unknown as ProjectSession;
    const controller = new AiController({
      session,
      ai: undefined,
      loadSettings: async () => {
        throw new Error('Not needed.');
      },
    });
    expect(await controller.apply()).not.toBeNull();
    expect(calls).toEqual([
      { label: 'Apply AI helper changes', options: { history: { before: AI_BEFORE_LABEL } } },
    ]);
    expect(AI_BEFORE_LABEL).toBe("Before the AI helper's changes");
  });
});
