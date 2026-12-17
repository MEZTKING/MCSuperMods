/**
 * The AI helper's read-only `find_template` (ADR 0161 D10; B1463): templates other people shared,
 * read from main's kept templates index with `refresh: 'never'` (asking makes no request),
 * matched by the helper's words, each with Get more's card in words; nothing while the
 * catalogue is not open or without the window's templates; a recalled version and one the
 * re-check marked are never named; a template in My templates says so; through the executor.
 */

import { createMemoryFileSystem } from '@msm/core';
import type { TemplateCatalogueVersion, TemplateIndex } from '@msm/core/template';
import { describe, expect, it } from 'vitest';
import {
  FIND_TEMPLATE_NOT_OPEN,
  FIND_TEMPLATE_WHERE,
  findTemplate,
  matchTemplates,
  type TemplateToolReader,
} from '../../src/renderer/src/ai/template-tool';
import { createToolExecutor } from '../../src/renderer/src/ai/tool-executor';
import { PendingChangeset } from '../../src/renderer/src/changeset/changeset';
import type { TemplateCatalogueView } from '../../src/shared/templates';
import { newSession } from '../session-fixture';

const version = (
  number: string,
  date: string,
  more: Partial<TemplateCatalogueVersion> = {},
): TemplateCatalogueVersion => ({
  version: number,
  file: `t/${number}.msmtemplate`,
  sha256: 'ab'.repeat(32),
  size: 2000,
  date,
  madeWith: '9.9.0',
  targets: ['mc-26.4'],
  editions: ['java'],
  plugins: {},
  elements: { 'msm:block': 2, 'minecraft:recipe': 1 },
  hasScripts: false,
  licence: 'CC-BY-4.0',
  changelog: 'The first one.',
  picture: 'cd'.repeat(32),
  ...more,
});

const INDEX: TemplateIndex = {
  indexVersion: 1,
  templates: [
    {
      id: 'ann.ruby-tiles',
      title: 'Ruby tiles',
      description: 'A block of tiles with its model and picture.',
      category: 'Blocks',
      author: 'Ann',
      versions: [version('1.0.0', '2026-12-10')],
    },
    {
      id: 'bo.glow-lamp',
      title: 'Glow lamp',
      description: 'A lamp that glows at night, with a script.',
      category: 'Blocks',
      author: 'Bo',
      versions: [
        version('1.0.0', '2026-12-12', { hasScripts: true, editions: ['java', 'bedrock'] }),
      ],
    },
    {
      id: 'cy.old-chair',
      title: 'Old chair',
      description: 'A chair to sit on.',
      category: 'Blocks',
      author: 'Cy',
      versions: [version('1.0.0', '2026-12-01')],
    },
    {
      id: 'di.broken-sword',
      title: 'Broken sword',
      description: 'A sword that breaks.',
      category: 'Tools and armour',
      author: 'Di',
      versions: [version('1.0.0', '2026-12-02', { checked: { msm: '9.9.0', works: false } })],
    },
  ],
  recalled: [
    {
      id: 'cy.old-chair',
      version: '*',
      reason: 'It held a picture that was not the maker’s.',
      date: '2026-12-03',
    },
  ],
  updated: '2026-12-12',
} as TemplateIndex;

const view = (more: Partial<TemplateCatalogueView> = {}): TemplateCatalogueView => ({
  open: true,
  state: 'ok',
  message: null,
  checkedAt: '2026-12-12T00:00:00.000Z',
  index: INDEX,
  updates: [],
  ...more,
});

/** A reader that records what it was asked. */
function reader(answer: TemplateCatalogueView, kept: { id: string; version: string }[] = []) {
  const asked: unknown[] = [];
  const read: TemplateToolReader = {
    catalogue: async (request) => {
      asked.push(request);
      return answer;
    },
    list: async () => kept,
  };
  return { read, asked };
}

const page = <T>(items: readonly T[]) => ({ items: [...items] });

describe('find_template (ADR 0161 D10)', () => {
  it('finds a template by the user’s words, with Get more’s card in words', () => {
    const found = matchTemplates(view(), [], 'a ruby block template');
    expect(found.map((item) => item.id)).toEqual(['ann.ruby-tiles', 'bo.glow-lamp']);
    expect(found[0]).toMatchObject({
      title: 'Ruby tiles',
      sentence: 'A block of tiles with its model and picture.',
      category: 'Blocks',
      version: '1.0.0',
      by: 'Made by Ann',
      hasScripts: false,
      inMyTemplates: false,
    });
    expect(found[0]?.adds).toEqual(['2 blocks', '1 recipe']);
    expect(found[0]?.worksOn[0]).toBe('Java');
    expect(found[0]?.licence).toContain('CC BY 4.0');
    expect(matchTemplates(view(), [], 'lamp')[0]?.worksOn[0]).toBe('Java and Bedrock');
    expect(matchTemplates(view(), [], 'lamp')[0]?.hasScripts).toBe(true);
  });

  it('with only "template", every offered one, newest first; none for words that match nothing', () => {
    expect(matchTemplates(view(), [], 'templates').map((item) => item.id)).toEqual([
      'bo.glow-lamp',
      'ann.ruby-tiles',
    ]);
    expect(matchTemplates(view(), [], 'spaceship')).toEqual([]);
  });

  it('never names a recalled template or a version the re-check marked', () => {
    expect(matchTemplates(view(), [], 'chair')).toEqual([]);
    expect(matchTemplates(view(), [], 'sword')).toEqual([]);
  });

  it('says when the user has the template in My templates', () => {
    const found = matchTemplates(view(), [{ id: 'ann.ruby-tiles', version: '1.0.0' }], 'ruby');
    expect(found[0]?.inMyTemplates).toBe(true);
  });

  it('gives nothing while the catalogue is not open, and asks main with no request', async () => {
    const closed = reader(view({ open: false, state: 'not-open', index: null }));
    const answer = await findTemplate({ words: 'ruby' }, closed.read, page);
    expect(answer.value).toEqual({ open: false, message: FIND_TEMPLATE_NOT_OPEN, items: [] });
    expect(closed.asked).toEqual([{ refresh: 'never' }]);
    expect((await findTemplate({ words: 'ruby' }, null, page)).value).toEqual({
      open: false,
      message: FIND_TEMPLATE_NOT_OPEN,
      items: [],
    });
  });

  it('says where the user sees and adds it, and the kept list while it is being updated', async () => {
    const updating = reader(
      view({
        state: 'updating',
        message: 'The catalogue is being updated; try again in a few minutes.',
      }),
    );
    const answer = (await findTemplate({ words: 'ruby' }, updating.read, page)).value as {
      where: string;
      message: string;
      items: { id: string }[];
    };
    expect(answer.where).toBe(FIND_TEMPLATE_WHERE);
    expect(answer.where).toContain('"See it"');
    expect(answer.where).toContain('only the user presses "Add to my mod"');
    expect(answer.message).toBe('The catalogue is being updated; try again in a few minutes.');
    expect(answer.items.map((item) => item.id)).toEqual(['ann.ruby-tiles']);
    expect(updating.asked).toEqual([{ refresh: 'never' }]);
  });

  it('answers through the executor, paged, and changes nothing', async () => {
    const { session } = newSession(createMemoryFileSystem(), {}, { validationDelay: 0 });
    await session.newProject();
    const changeset = new PendingChangeset();
    const open = reader(view());
    const execute = createToolExecutor(
      session,
      changeset,
      {
        proposePlan: async () => ({ decision: 'revise', items: [], comments: '' }),
        checkpoint: async () => 'continue',
      },
      { templates: open.read },
    );
    const result = await execute(
      { requestId: 'r', toolUseId: 't', name: 'find_template', input: { words: 'tiles' } },
      new AbortController().signal,
    );
    expect(result.isError).not.toBe(true);
    const value = JSON.parse(result.content) as { open: boolean; items: { title: string }[] };
    expect(value.open).toBe(true);
    expect(value.items.map((item) => item.title)).toEqual(['Ruby tiles']);
    expect(changeset.items).toEqual([]);
    expect(open.asked).toEqual([{ refresh: 'never' }]);
  });
});
