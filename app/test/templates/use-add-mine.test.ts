/**
 * Adding one of My templates from the Add dialog (ADR 0161 D4; B1460): main's kept package read
 * back through the platform, added under the name typed as one undo step over the window's
 * session, with the mod's versions loaded from the session. The template is saved from a library
 * example (MSM's own pictures).
 */

import type { Project } from '@msm/core';
import { describe, expect, it, vi } from 'vitest';
import {
  type AddMineSession,
  addMyTemplate,
  templateBaseName,
} from '../../src/renderer/src/templates/use/add-mine';
import type { TemplatesPlatform } from '../../src/shared/templates';
import { elementIn, emptyMod, exampleMod, lower, saveTemplate, thingsOf } from './fixture';

const REF = { id: 'msmtests.amber_ore', version: '1.0.0' };

async function kept() {
  const { session } = await exampleMod('example_popular_amber_realm');
  const made = await saveTemplate(session, [{ id: 'demo:amber_ore', kind: 'msm:block' }], 'amber');
  if (!made.ok) throw new Error(made.problems.map((problem) => problem.sentence).join(' '));
  const read = vi.fn<TemplatesPlatform['read']>(async () => ({
    ok: true as const,
    record: {} as never,
    entries: [...made.entries],
  }));
  return { read };
}

describe('adding one of My templates (B1460)', () => {
  it('takes a base name from the words typed', () => {
    expect(templateBaseName('  Blue Ruby ')).toBe('blue_ruby');
    expect(templateBaseName('ruby.ore/x')).toBe('rubyorex');
    expect(templateBaseName('!!')).toBe('');
  });

  it('adds it under the name typed as one undo step and says what it did', async () => {
    const { read } = await kept();
    const { session } = await emptyMod();
    const namespace = session.snapshot.project?.namespaces[0]?.name as string;
    const before = thingsOf(session.snapshot.project);
    const result = await addMyTemplate(
      { ref: REF, name: 'Topaz' },
      {
        platform: { read },
        session: session as unknown as AddMineSession,
        lower: (project, target) => lower(session, project, target),
      },
    );
    expect(read).toHaveBeenCalledWith(REF);
    expect(result.sentences[0]).toMatch(/^Added Amber ore: \d+ things?\.$/);
    expect(result.added.map((ref) => ref.id)).toContain(`${namespace}:topaz_ore`);
    expect(
      elementIn(session.snapshot.project as Project, `${namespace}:topaz_ore`, 'msm:block'),
    ).toBeDefined();
    session.undo();
    expect(thingsOf(session.snapshot.project)).toEqual(before);
  });

  it('refuses without a name, and says main’s sentence when the package is gone', async () => {
    const { session } = await emptyMod();
    const deps = {
      platform: {
        read: async () => ({
          ok: false as const,
          code: 'not-found' as const,
          message: 'That template is not in My templates.',
        }),
      },
      session: session as unknown as AddMineSession,
    };
    await expect(addMyTemplate({ ref: REF, name: '  ' }, deps)).rejects.toThrow(
      'Enter a name for it, for example "Ruby".',
    );
    await expect(addMyTemplate({ ref: REF, name: 'Topaz' }, deps)).rejects.toThrow(
      'That template is not in My templates.',
    );
  });
});
