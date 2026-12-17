/**
 * **Save as a template…**'s model (B1459): the fields' checks and first values, the id and the
 * next version, the card's picture, the plugins a template needs, and the save through the
 * window's own ports on a library example (MSM's own pictures), within 2 s for 20 things.
 */

import type { Element, ElementRef, Project } from '@msm/core';
import { readTemplateEntries } from '@msm/core/template';
import { describe, expect, it, vi } from 'vitest';
import { builtInPlugins } from '../../src/renderer/src/plugins/built-in';
import { buildSessionReferenceIndex } from '../../src/renderer/src/session/references';
import {
  categoryOf,
  firstForm,
  firstTicks,
  formProblems,
  nextTemplateVersion,
  SAVE_TEMPLATE_WORDS,
  type SaveTemplateForm,
  templateIdOf,
  templateSlug,
} from '../../src/renderer/src/templates/save/model';
import { sessionSavePorts } from '../../src/renderer/src/templates/save/ports';
import {
  pictureOf,
  pluginsNeeded,
  type SaveTemplatePorts,
  saveAsTemplate,
} from '../../src/renderer/src/templates/save/run';
import type { TemplateListItem, TemplateRecord } from '../../src/shared/templates';
import { exampleMod } from './fixture';

const FORM: SaveTemplateForm = {
  title: 'Amber ore',
  description: 'An ore that drops ambers.',
  category: 'Blocks',
  licence: 'CC-BY-4.0',
  author: 'MSM tests',
  own: true,
};

const listed = (id: string, version: string) => ({ id, version }) as TemplateListItem;

/** Main's side as a stand-in: My templates in memory, the version given. */
function mainStub(kept: TemplateListItem[] = []) {
  const saved: { entries: { path: string; bytes: Uint8Array }[] }[] = [];
  const templates = {
    list: vi.fn(async () => kept),
    save: vi.fn(async (request: { entries: { path: string; bytes: Uint8Array }[] }) => {
      saved.push(request);
      const { manifest } = readTemplateEntries(request.entries);
      return {
        ok: true as const,
        record: {
          id: manifest.id,
          version: manifest.version,
          sha256: '0'.repeat(64),
          size: 1,
          source: 'made-here',
          from: null,
          savedAt: '2026-12-17T00:00:00.000Z',
          manifest,
          hasPicture: request.entries.some((entry) => entry.path === 'picture.png'),
        } satisfies TemplateRecord,
      };
    }),
  };
  return { templates, saved };
}

describe('the Save dialog’s fields (B1459)', () => {
  it('makes the id from the maker and the title, in lower case', () => {
    expect(templateSlug('Amber Ore!')).toBe('amber_ore');
    expect(templateSlug('  Élan  ')).toBe('elan');
    expect(templateSlug('***')).toBe('template');
    expect(templateIdOf({ author: 'Ann B', title: 'Amber ore' })).toBe('ann_b.amber_ore');
    expect(templateIdOf({ author: '', title: '' })).toBe('maker.template');
    expect(templateSlug('x'.repeat(60))).toHaveLength(40);
  });

  it('starts at 1.0.0 and goes one patch past the newest kept version of the same id', () => {
    expect(nextTemplateVersion([], 'a.b')).toBe('1.0.0');
    expect(
      nextTemplateVersion(
        [listed('a.b', '1.0.0'), listed('a.b', '1.2.3'), listed('c.d', '9.0.0')],
        'a.b',
      ),
    ).toBe('1.2.4');
  });

  it('names every missing field and the tick in words', () => {
    expect(formProblems(FORM)).toEqual([]);
    expect(formProblems({ ...FORM, title: ' ', description: '', author: '', own: false })).toEqual([
      SAVE_TEMPLATE_WORDS.titleMissing,
      SAVE_TEMPLATE_WORDS.descriptionMissing,
      SAVE_TEMPLATE_WORDS.authorMissing,
      "Tick that the pictures and sounds are your own, not Minecraft's.",
    ]);
    expect(formProblems({ ...FORM, title: 'x'.repeat(81) })).toEqual([
      'The title can be at most 80 characters.',
    ]);
  });

  it('starts with the thing’s name, CC BY 4.0, the mod’s maker and the tick off', async () => {
    const { project } = await exampleMod('example_popular_amber_realm');
    const ore = project.namespaces[0]?.elements.find((each) => each.id === 'demo:amber_ore');
    const form = firstForm(
      {
        ...project,
        namespaces: [
          {
            name: 'demo',
            assets: [],
            elements: [
              {
                formatVersion: 1,
                id: 'demo:mod',
                kind: 'msm:mod',
                data: { authors: ['Ann'] },
                meta: { createdAt: '2000-01-01T00:00:00.000Z' },
              },
            ],
          },
        ],
      } as Project,
      ore === undefined ? [] : [ore],
    );
    expect(form).toEqual({
      title: 'Amber Ore',
      description: '',
      category: 'Blocks',
      licence: 'CC-BY-4.0',
      author: 'Ann',
      own: false,
    });
    expect(categoryOf('msm:entity')).toBe('Mobs');
    expect(categoryOf('minecraft:recipe')).toBe('Recipes and loot');
  });

  it('takes the first small PNG picture for the card, none without one', () => {
    const small = new Uint8Array([1, 2, 3]);
    expect(
      pictureOf({
        elements: [],
        assets: [
          { namespace: 'demo', path: 'sounds/x.ogg', bytes: new Uint8Array([9]) },
          { namespace: 'demo', path: 'models/x.png', bytes: new Uint8Array([7]) },
          { namespace: 'demo', path: 'textures/block/x.png', bytes: small },
        ],
      }),
    ).toBe(small);
    expect(pictureOf({ elements: [], assets: [] })).toBeNull();
    expect(
      pictureOf({
        elements: [],
        assets: [{ namespace: 'demo', path: 'textures/a.png', bytes: new Uint8Array(600 * 1024) }],
      }),
    ).toBeNull();
  });

  it('names a third-party plugin a kind needs with a range, never a built-in kind', () => {
    expect(
      pluginsNeeded([{ kind: 'msm:block' }, { kind: 'acme:gizmo' }], (kind) =>
        kind === 'acme:gizmo' ? { id: 'acme.gizmos', version: '2.1.0' } : undefined,
      ),
    ).toEqual({ 'acme.gizmos': '^2.1.0' });
  });
});

describe('saving a template (B1459)', () => {
  const chosen: ElementRef[] = [{ id: 'demo:amber_ore', kind: 'msm:block' }];

  it('keeps the checked template in My templates with its manifest and pictures', async () => {
    const { session, project } = await exampleMod('example_popular_amber_realm');
    const { templates, saved } = mainStub([listed('msm_tests.amber_ore', '1.0.0')]);
    const ports = sessionSavePorts(project, session, {
      templates: templates as never,
      appVersion: async () => '9.9.0',
      plugins: builtInPlugins,
      references: async (inMemory) =>
        buildSessionReferenceIndex(inMemory, session.registry, await session.schemas()).all(),
    });
    const result = await saveAsTemplate(
      { project, chosen, ticked: firstTicks(project, chosen), form: FORM },
      ports,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.worksOn).toBe('Java');
    expect(result.record.version).toBe('1.0.1');
    const { manifest, bundle } = readTemplateEntries(saved[0]?.entries ?? []);
    expect(manifest).toMatchObject({
      id: 'msm_tests.amber_ore',
      title: 'Amber ore',
      licence: 'CC-BY-4.0',
      madeWith: '9.9.0',
      targets: project.targets,
      editions: ['java'],
      hasScripts: false,
    });
    expect(bundle.elements.map((entry) => entry.id)).toContain('{{namespace}}:{{name}}');
    expect(saved[0]?.entries.some((entry) => entry.path === 'picture.png')).toBe(true);
  });

  it('says in words why a save was refused, by the fields, the check or main', async () => {
    const { session, project } = await exampleMod('example_popular_amber_realm');
    const { templates } = mainStub();
    const ports = sessionSavePorts(project, session, {
      templates: templates as never,
      appVersion: async () => '9.9.0',
      plugins: builtInPlugins,
      references: async (inMemory) =>
        buildSessionReferenceIndex(inMemory, session.registry, await session.schemas()).all(),
    });
    const ticked = firstTicks(project, chosen);
    const missing = await saveAsTemplate(
      { project, chosen, ticked, form: { ...FORM, own: false } },
      ports,
    );
    expect(missing).toEqual({
      ok: false,
      sentences: ["Tick that the pictures and sounds are your own, not Minecraft's."],
    });
    expect(templates.save).not.toHaveBeenCalled();
    const refusedByMain: SaveTemplatePorts = {
      ...ports,
      save: async () => ({ ok: false, code: 'refused', message: 'The template is too big.' }),
    };
    expect(await saveAsTemplate({ project, chosen, ticked, form: FORM }, refusedByMain)).toEqual({
      ok: false,
      sentences: ['The template is too big.'],
    });
    const failsToLower: SaveTemplatePorts = {
      ...ports,
      lower: async (inMemory) => {
        const first = inMemory.namespaces[0]?.elements[0] as Element;
        return [
          {
            severity: 'error',
            code: 'test.refused',
            message: 'it is refused here',
            elementId: first.id,
            elementKind: first.kind,
          },
        ];
      },
    };
    const refused = await saveAsTemplate({ project, chosen, ticked, form: FORM }, failsToLower);
    expect(refused.ok).toBe(false);
    expect(refused.ok ? [] : refused.sentences[0]).toMatch(
      /does not work on Minecraft .*: it is refused here/,
    );
  });

  it('saves 20 things with their pictures within 2 s through the window’s ports', async () => {
    const { session, project } = await exampleMod('example_popular_amber_realm');
    await session.schemas();
    const twenty = (project as Project).namespaces
      .flatMap((namespace) => namespace.elements)
      .filter((element) => element.kind !== 'minecraft:pack_mcmeta')
      .slice(0, 20)
      .map((element) => ({ id: element.id, kind: element.kind }));
    expect(twenty).toHaveLength(20);
    const { templates } = mainStub();
    const ports = sessionSavePorts(project, session, {
      templates: templates as never,
      appVersion: async () => '9.9.0',
      plugins: builtInPlugins,
      references: async (inMemory) =>
        buildSessionReferenceIndex(inMemory, session.registry, await session.schemas()).all(),
    });
    // Once to load the version's hooks, as the window has them by the time the dialog opens.
    await saveAsTemplate({ project, chosen: twenty, ticked: new Set(), form: FORM }, ports);
    const result = await saveAsTemplate(
      { project, chosen: twenty, ticked: new Set(), form: FORM },
      ports,
    );
    expect(result.ok).toBe(true);
    const ms = result.ok ? result.ms : Number.POSITIVE_INFINITY;
    console.info(`B1459 Save as a template, 20 things through the window's ports: ${ms} ms`);
    expect(ms).toBeLessThan(2000);
  });
});
