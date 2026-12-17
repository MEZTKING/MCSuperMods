/**
 * **Fix it** on a name Bedrock does not take (ADR 0160 D3; B1436): the rename with references on
 * the real project session, one undo step: the thing takes the name Bedrock takes, what uses it
 * follows, and one Undo puts both back.
 */
import { createMemoryFileSystem, findElement, type ResourceLocation } from '@msm/core';
import { describe, expect, it } from 'vitest';
import { renameForBedrock } from '../../../src/renderer/src/bedrock-project/notes';
import { newSession } from '../../session-fixture';

describe('Fix it on a Bedrock name', () => {
  it('renames with references as one undo step', async () => {
    const { session } = newSession(createMemoryFileSystem());
    expect(await session.newProject()).toEqual({ ok: true });
    session.addElement({
      id: 'demo:gems/greet',
      kind: 'minecraft:function',
      data: { lines: ['say hello'] },
    });
    session.addElement({
      id: 'demo:main',
      kind: 'minecraft:function',
      data: { lines: ['function demo:gems/greet'] },
    });
    const before = session.snapshot.project;
    expect(
      renameForBedrock(
        session,
        { id: 'demo:gems/greet' as ResourceLocation, kind: 'minecraft:function' },
        'demo:gems_greet',
      ),
    ).toBeNull();
    const after = session.snapshot.project;
    if (after === null || before === null) throw new Error('no project');
    expect(findElement(after, 'demo:gems/greet' as ResourceLocation)).toBeUndefined();
    expect(findElement(after, 'demo:gems_greet' as ResourceLocation)).toBeDefined();
    expect(findElement(after, 'demo:main' as ResourceLocation)?.data).toEqual({
      lines: ['function demo:gems_greet'],
    });
    expect(session.undo()).toBe(true);
    expect(session.snapshot.project).toEqual(before);
  });
});
