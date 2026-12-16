/**
 * **Fill it in for me** (ADR 0152 D5, D6; B1266): the changelog drafted from a made-up history
 * (three points and a publish) and without one, and the description drafted from **What this mod
 * does** with a brought-in pack's credit line and for a mod with nothing to list. Made-up mods,
 * points and names only; nothing talks to main or Modrinth.
 */

import {
  createEmptyProject,
  type Element,
  type HistoryPoint,
  type PointFile,
  type Project,
  projectFilesOf,
  summaryOf,
} from '@msm/core';
import { describe, expect, it } from 'vitest';
import { changelogDraft, historyChanges } from '../../../src/renderer/src/publish/drafts/changelog';
import { descriptionDraft, MADE_WITH } from '../../../src/renderer/src/publish/drafts/description';
import type { PublishRecord } from '../../../src/renderer/src/publish/record';
import { whatsInModModel } from '../../../src/renderer/src/whats-in-mod/model';
import type { HistoryPlatform, HistoryPointView } from '../../../src/shared/history';
import { builtInKindRegistry } from '../../helpers/shared-ids-fixture';
import { defaultTarget } from '../../session-fixture';
import { el, madeUpMod } from '../../whats-in-mod/made-up-mod';

const registry = builtInKindRegistry();

function mod(elements: Element[]): Project {
  const project = createEmptyProject('Ruby Things', { targets: [defaultTarget.id], plugins: [] });
  project.namespaces = [{ name: 'ruby', elements, assets: [] }];
  return project;
}

const block = (name: string, words: string, extra = {}) =>
  el(`ruby:${name}`, 'msm:block', { display_name: words, format: 1, ...extra });

async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>),
  );
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** The point a publish marked, made from `project` with Web Crypto's SHA-256. */
async function pointOf(project: Project, sequence: number): Promise<HistoryPoint> {
  const files: Record<string, PointFile> = {};
  for (const [path, bytes] of projectFilesOf(project, registry)) {
    files[path] = { sha256: await sha256(bytes), size: bytes.length };
  }
  return {
    formatVersion: 1,
    id: `p${sequence}`,
    sequence,
    createdAt: '2026-12-10T10:00:00.000Z',
    kind: 'published',
    label: 'Published 1.0.0 to Modrinth',
    project: summaryOf(project),
    files,
    counts: { elements: 0, kinds: {}, pictures: 0, sounds: 0, otherAssets: 0 },
  };
}

function view(
  point: Pick<HistoryPointView, 'id' | 'sequence' | 'kind' | 'label'> & {
    name?: string;
  },
): HistoryPointView {
  return {
    createdAt: '2026-12-10T10:00:00.000Z',
    project: { name: 'Ruby Things', targets: [defaultTarget.id], namespaces: ['ruby'] },
    counts: { elements: 0, kinds: {}, pictures: 0, sounds: 0, otherAssets: 0 },
    files: 0,
    bytes: 0,
    ...point,
  };
}

const RECORD: PublishRecord = {
  modrinth: {
    projectId: 'PROJ0001',
    slug: 'ruby-things',
    title: 'Ruby Things',
    versions: [],
    things: [
      { id: 'ruby:ruby_block', kind: 'msm:block' },
      { id: 'ruby:old_block', kind: 'msm:block' },
    ],
  },
};

describe('the changelog draft (ADR 0152 D5)', () => {
  it('reads a history of three points since a publish into labels and Added, Changed, Removed', async () => {
    const before = mod([
      block('ruby_block', 'Ruby Block'),
      block('old_block', 'Old Block'),
      block('lamp', 'Ruby Lamp'),
    ]);
    const now = mod([
      block('ruby_block', 'Ruby Block', { hardness: 4 }),
      block('lamp', 'Ruby Lamp'),
      block('ruby_ore', 'Ruby Ore'),
    ]);
    const published = await pointOf(before, 4);
    const history: Pick<HistoryPlatform, 'list' | 'read'> = {
      list: async () => ({
        ok: true,
        enabled: true,
        writable: true,
        notice: null,
        damaged: [],
        points: [
          view({ id: 'p7', sequence: 7, kind: 'save', label: 'Ruby ore added' }),
          view({
            id: 'p6',
            sequence: 6,
            kind: 'named',
            label: 'Changes saved',
            name: 'Harder rubies',
          }),
          view({ id: 'p5', sequence: 5, kind: 'save', label: 'Old block removed' }),
          view({ id: 'p4', sequence: 4, kind: 'published', label: published.label }),
          view({ id: 'p3', sequence: 3, kind: 'save', label: 'Ruby lamp added' }),
        ],
      }),
      read: async (request) => {
        expect(request).toEqual({ id: 'p4', paths: [] });
        return { ok: true, point: published, files: [] };
      },
    };
    const changes = await historyChanges(history, now, registry);
    expect(changes?.labels).toEqual(['Old block removed', 'Harder rubies', 'Ruby ore added']);
    expect(changelogDraft({ project: now, record: RECORD, history: changes })).toBe(
      [
        '### Since the last version',
        '',
        '- Old block removed',
        '- Harder rubies',
        '- Ruby ore added',
        '',
        '### Added',
        '',
        '- Ruby Ore (block)',
        '',
        '### Changed',
        '',
        '- Ruby Block (block)',
        '',
        '### Removed',
        '',
        '- Old block (block)',
        '',
      ].join('\n'),
    );
  });

  it('without history compares the mod with the record, and says the first version without one', async () => {
    const now = mod([block('ruby_block', 'Ruby Block'), block('ruby_ore', 'Ruby Ore')]);
    expect(await historyChanges(undefined, now, registry)).toBeNull();
    const off: Pick<HistoryPlatform, 'list' | 'read'> = {
      list: async () => ({
        ok: true,
        enabled: false,
        writable: true,
        notice: null,
        damaged: [],
        points: [],
      }),
      read: async () => {
        throw new Error('not read');
      },
    };
    expect(await historyChanges(off, now, registry)).toBeNull();
    expect(changelogDraft({ project: now, record: RECORD, history: null })).toBe(
      '### Added\n\n- Ruby Ore (block)\n\n### Removed\n\n- Old block (block)\n',
    );
    expect(changelogDraft({ project: mod([]), record: {}, history: null })).toBe(
      'The first version.\n',
    );
    expect(
      changelogDraft({
        project: mod([block('ruby_block', 'Ruby Block'), block('old_block', 'Old Block')]),
        record: RECORD,
        history: null,
      }),
    ).toBe('Nothing in the mod changed since the last version.\n');
  });
});

describe('the description draft (ADR 0152 D6)', () => {
  it('lists what a brought-in pack adds, how to get it, the version, Fabric API and its credit line', () => {
    const model = whatsInModModel({ project: madeUpMod(defaultTarget.id) });
    const text = descriptionDraft(model, {
      mcVersion: defaultTarget.mcVersion,
      routes: ['fabric-mod', 'data-pack'],
    });
    expect(text.startsWith(`${model.summary}\n\n## What it adds\n\n### Blocks\n\n`)).toBe(true);
    expect(text).toContain('- Amber Log');
    expect(text).toContain('## How to get them');
    expect(text).toContain(
      `- Minecraft ${defaultTarget.mcVersion}\n- Fabric Loader and Fabric API`,
    );
    expect(text).toContain(
      '## Credits\n\n- Uses [Amber Woods](https://example.invalid/amber-woods) by Made-up Maker (MIT',
    );
    expect(text.endsWith(`${MADE_WITH}\n`)).toBe(true);
    expect(text).not.toContain('amber:');
  });

  it('names NeoForge in what you need when the NeoForge mod is published (ADR 0159 D6)', () => {
    const model = whatsInModModel({ project: madeUpMod(defaultTarget.id) });
    const text = descriptionDraft(model, {
      mcVersion: defaultTarget.mcVersion,
      routes: ['fabric-mod', 'neoforge-mod'],
    });
    expect(text).toContain(
      `- Minecraft ${defaultTarget.mcVersion}\n- Fabric Loader and Fabric API\n- NeoForge`,
    );
    expect(
      descriptionDraft(model, { mcVersion: defaultTarget.mcVersion, routes: ['neoforge-mod'] }),
    ).toContain(`- Minecraft ${defaultTarget.mcVersion}\n- NeoForge\n`);
  });

  it('leaves out Fabric API without a Fabric version and a credit for a public-domain pack', () => {
    const project = madeUpMod(defaultTarget.id);
    project.settings = {
      'msm.source': {
        ...(project.settings['msm.source'] as object),
        licence: { id: 'CC0-1.0' },
      },
    };
    const text = descriptionDraft(whatsInModModel({ project }), {
      mcVersion: defaultTarget.mcVersion,
      routes: ['data-pack'],
    });
    expect(text).not.toContain('Fabric API');
    expect(text).not.toContain('## Credits');
  });

  it('asks for words for a mod with nothing to list', () => {
    const text = descriptionDraft(whatsInModModel({ project: mod([]) }), {
      mcVersion: defaultTarget.mcVersion,
      routes: ['data-pack'],
    });
    expect(text).toBe(
      `Say here what your mod adds or changes.\n\n## What you need\n\n- Minecraft ${defaultTarget.mcVersion}\n\n${MADE_WITH}\n`,
    );
  });
});
