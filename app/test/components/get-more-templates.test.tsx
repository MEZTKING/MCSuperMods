// @vitest-environment happy-dom
/**
 * Get more with **Plugins** and **Templates**, and **See it** (ADR 0161 D8; B1461): the two tabs
 * (and Plugins alone where the window has no templates), a template's card and its words, the
 * catalogue not open with nothing asked of the catalogue, the `updating` state over the kept
 * list, See it on a made-up template drawn within 2 s of its download, **Keep it**, **Add to my
 * mod** with its name question or handed to the Add dialog, **Update ready** with what changed,
 * a recalled version and the re-check's mark, Needs' **Get it**, the filter and the order, the
 * Add dialog's **Get more templates…**, and the report link's repository kept equal to main's.
 * Templates are made up from MSM's own words and pictures.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  elementCounts,
  type TemplateCatalogueVersion,
  type TemplateEntry,
  type TemplateIndex,
  type TemplateManifest,
  templateEntries,
} from '@msm/core/template';
import { builtInTargets, defaultTargetId } from '@msm/targets';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { NewElementDialog } from '../../src/renderer/src/components/NewElementDialog';
import { GetMore } from '../../src/renderer/src/components/plugins/GetMore';
import {
  requestGetMoreTemplates,
  takeGetMoreRequest,
  takeGetMoreTemplatesRequest,
} from '../../src/renderer/src/components/plugins/get-more-request';
import {
  COMMUNITY_ISSUES,
  listedBedrockWords,
  listedManifest,
  orderTemplateCards,
  templateCards,
  templateChangesBetween,
} from '../../src/renderer/src/components/plugins/template-catalogue';
import { seeItName, seeItPreview } from '../../src/renderer/src/templates/see-it/preview';
import type { CatalogueView, PluginsPlatform } from '../../src/shared/platform';
import type {
  TemplateCatalogueView,
  TemplateListItem,
  TemplateOpened,
  TemplateRecord,
} from '../../src/shared/templates';
import { LAZY_CHUNK_TIMEOUT_MS, PRELOAD_TIMEOUT_MS, preloadChunks } from './lazy-chunks';

const WAIT = { timeout: LAZY_CHUNK_TIMEOUT_MS };
const SHA = 'ab'.repeat(32);
const TARGET = defaultTargetId;

/** A made-up PNG: the signature and a few bytes (drawn as a flat picture without WebGL). */
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

/** A block with its model and picture, in placeholders, as Save as a template… writes it. */
function madeUpEntries(title = 'Ruby tiles'): TemplateEntry[] {
  const elements = [
    {
      id: '{{namespace}}:{{name}}_tiles' as never,
      kind: 'msm:block',
      data: {
        display_name: '{{Name}} tiles',
        format: 1,
        loot: 'self',
        model: '{{namespace}}:block/{{name}}_tiles',
        sound_type: 'stone',
      },
    },
    {
      id: '{{namespace}}:block/{{name}}_tiles' as never,
      kind: 'minecraft:model',
      data: {
        parent: 'minecraft:block/cube_all',
        textures: { all: '{{namespace}}:block/{{name}}_tiles' },
      },
    },
  ];
  const manifest: TemplateManifest = {
    formatVersion: 1,
    id: 'ann.ruby-tiles',
    title,
    description: 'A block of tiles with its model and picture.',
    category: 'Blocks',
    version: '1.1.0',
    author: 'Ann',
    licence: 'CC-BY-4.0',
    madeWith: '9.9.0',
    targets: [TARGET],
    editions: ['java', 'bedrock'],
    plugins: {},
    elements: elementCounts(elements),
    hasScripts: false,
  };
  return templateEntries(
    {
      elements,
      assets: [
        { namespace: '{{namespace}}', path: 'textures/block/{{name}}_tiles.png', bytes: PNG },
      ],
    },
    manifest,
    PNG,
  );
}

const version = (
  number: string,
  overrides: Partial<TemplateCatalogueVersion> = {},
): TemplateCatalogueVersion => ({
  version: number,
  file: `ann.ruby-tiles/${number}.msmtemplate`,
  sha256: SHA,
  size: 2000,
  date: number === '1.1.0' ? '2026-12-12' : '2026-12-01',
  madeWith: '9.9.0',
  targets: [TARGET],
  editions: ['java', 'bedrock'],
  plugins: {},
  elements: { 'minecraft:model': 1, 'msm:block': 1 },
  hasScripts: false,
  licence: 'CC-BY-4.0',
  changelog: `What changed in ${number}.`,
  picture: SHA,
  ...overrides,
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
      talk: 'https://github.com/MEZTKING/MCSuperMods-Community/issues/7',
      versions: [version('1.1.0'), version('1.0.0')],
    },
    {
      id: 'bo.lamps',
      title: 'Amber lamps',
      description: 'Lamps that glow amber.',
      category: 'Blocks',
      author: 'Bo',
      versions: [
        version('2.0.0', {
          date: '2026-12-02',
          hasScripts: true,
          plugins: { 'sample.tools': '^1.0.0' },
          editions: ['java'],
          bedrock: { leftOut: 1, total: 2 },
        }),
      ],
    },
    {
      id: 'cy.gone',
      title: 'Gone things',
      description: 'Was not safe.',
      category: 'Items',
      author: 'Cy',
      versions: [version('0.1.0', { date: '2026-11-01' })],
    },
    {
      id: 'di.old',
      title: 'Old trick',
      description: 'Stopped working.',
      category: 'Items',
      author: 'Di',
      versions: [version('1.0.0', { date: '2026-11-02', checked: { msm: '9.9.0', works: false } })],
    },
  ],
  recalled: [{ id: 'cy.gone', version: '*', reason: 'It broke worlds.', date: '2026-12-03' }],
  updated: '2026-12-12',
};

const templatesView = (overrides: Partial<TemplateCatalogueView> = {}): TemplateCatalogueView => ({
  open: true,
  state: 'ok',
  message: null,
  checkedAt: '2026-12-12T08:00:00.000Z',
  index: INDEX,
  updates: [],
  ...overrides,
});

const MANIFEST_OF = (ver: string): TemplateManifest =>
  listedManifest(INDEX.templates[0] as never, version(ver));

const record = (ver: string): TemplateRecord => ({
  id: 'ann.ruby-tiles',
  version: ver,
  sha256: SHA,
  size: 2000,
  source: 'catalogue',
  from: 'https://catalogue.test/templates/ann.ruby-tiles/1.1.0.msmtemplate',
  savedAt: '2026-12-17T00:00:00.000Z',
  manifest: MANIFEST_OF(ver),
  hasPicture: true,
});

const opened = (ver: string, kept = false): TemplateOpened => ({
  handle: `h-${ver}`,
  fileName: `ann.ruby-tiles-${ver}.msmtemplate`,
  sha256: SHA,
  size: 2000,
  source: 'catalogue',
  manifest: MANIFEST_OF(ver),
  picture: null,
  kept,
});

function fakeTemplates(
  view: TemplateCatalogueView = templatesView(),
  kept: TemplateListItem[] = [],
) {
  return {
    catalogue: vi.fn(async () => view),
    cataloguePicture: vi.fn(async () => 'iVBORw0KGgo='),
    fromCatalogue: vi.fn(async (ref: { id: string; version: string }) => ({
      ok: true as const,
      opened: opened(ref.version),
    })),
    openedEntries: vi.fn(async () => ({ ok: true as const, entries: madeUpEntries() })),
    keep: vi.fn(async () => ({ ok: true as const, record: record('1.1.0') })),
    list: vi.fn(async () => kept),
  };
}

const pluginsView = (overrides: Partial<CatalogueView> = {}): CatalogueView => ({
  open: true,
  state: 'ok',
  message: null,
  lookForUpdates: true,
  checkedAt: '2026-12-03T08:00:00.000Z',
  index: {
    indexVersion: 1,
    plugins: [
      {
        id: 'sample.tools',
        name: 'Tools',
        sentence: 'Adds handy tools to your mod.',
        author: 'Ann',
        source: 'https://example.com/tools',
        licence: 'MIT',
        pictures: [],
        versions: [
          {
            version: '1.0.0',
            url: 'https://plugin.test/tools-1.0.0.msmplugin',
            sha256: SHA,
            size: 2000,
            api: '^1.31.0',
            permissions: ['storage'],
            capabilities: ['commands'],
            experimental: [],
            livePreview: true,
            changelog: 'The first one.',
            date: '2026-12-01',
          },
        ],
      },
    ],
    recalled: [],
    updated: '2026-12-01',
  },
  ...overrides,
});

function fakePlugins(view: CatalogueView = pluginsView()) {
  return {
    catalogue: vi.fn(async () => view),
    cataloguePicture: vi.fn(async () => null),
    stageFromCatalogue: vi.fn(),
  } satisfies Required<
    Pick<PluginsPlatform, 'catalogue' | 'cataloguePicture' | 'stageFromCatalogue'>
  >;
}

function renderGetMore(
  templates: ReturnType<typeof fakeTemplates> | null,
  extra: Partial<Parameters<typeof GetMore>[0]> = {},
  plugins = fakePlugins(),
) {
  render(
    <GetMore
      platform={plugins}
      overview={null}
      onStaged={() => undefined}
      apiOk={() => true}
      templates={templates}
      {...extra}
    />,
  );
  return plugins;
}

async function openTemplatesTab() {
  const user = userEvent.setup();
  await user.click(screen.getByTestId('get-more-tab-templates'));
  await screen.findByTestId('get-more-templates', {}, WAIT);
  return user;
}

beforeAll(async () => {
  await preloadChunks(
    () => import('../../src/renderer/src/components/plugins/TemplateCard'),
    () => import('../../src/renderer/src/components/plugins/TemplateSeeIt'),
    () => import('../../src/renderer/src/components/plugins/GetMoreTemplatesDialog'),
    () => import('../../src/renderer/src/components/templates/MyTemplatesGroup'),
  );
}, PRELOAD_TIMEOUT_MS);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  takeGetMoreRequest();
  takeGetMoreTemplatesRequest();
});

describe('the templates model (B1461)', () => {
  it('says where each listed template stands', () => {
    const cards = templateCards(INDEX, []);
    expect(cards.map((card) => [card.template.id, card.state])).toEqual([
      ['ann.ruby-tiles', 'add'],
      ['bo.lamps', 'add'],
      ['cy.gone', 'recalled'],
      ['di.old', 'does-not-work'],
    ]);
    expect(cards[0]?.offered?.version).toBe('1.1.0');
    expect(cards[2]?.recalledWhy).toBe('It broke worlds.');
    expect(cards[3]?.notWorking).toBe('9.9.0');
    const kept = templateCards(INDEX, [{ id: 'ann.ruby-tiles', version: '1.1.0' }]);
    expect(kept[0]?.state).toBe('kept');
    const older = templateCards(INDEX, [{ id: 'ann.ruby-tiles', version: '1.0.0' }]);
    expect(older[0]?.state).toBe('update');
    expect(older[0]?.kept).toBe('1.0.0');
  });

  it('orders newest first or by name, and lists the changes between two versions', () => {
    const cards = templateCards(INDEX, []);
    expect(orderTemplateCards(cards, 'newest').map((card) => card.template.id)).toEqual([
      'ann.ruby-tiles',
      'bo.lamps',
      'di.old',
      'cy.gone',
    ]);
    expect(orderTemplateCards(cards, 'name').map((card) => card.template.title)).toEqual([
      'Amber lamps',
      'Gone things',
      'Old trick',
      'Ruby tiles',
    ]);
    const changes = templateChangesBetween(INDEX.templates[0] as never, '1.0.0', '1.1.0');
    expect(changes.map((entry) => entry.version)).toEqual(['1.1.0']);
  });

  it('reads a package into a preview in its own names, planned against an empty mod', () => {
    expect(seeItName('Ruby tiles')).toBe('ruby');
    expect(seeItName('A b')).toBe('thing');
    const preview = seeItPreview(madeUpEntries(), {
      knownTarget: (id) => id === TARGET,
      fallbackTarget: null,
      isKnownKind: () => true,
    });
    expect(preview.targetId).toBe(TARGET);
    expect(preview.bundle.elements.map((element) => element.id)).toEqual([
      'my_mod:block/ruby_tiles',
      'my_mod:ruby_tiles',
    ]);
    expect(preview.bundle.assets.map((asset) => `${asset.namespace}/${asset.path}`)).toEqual([
      'my_mod/textures/block/ruby_tiles.png',
    ]);
    expect(preview.project.namespaces).toEqual([]);
    expect(preview.plan?.entries.length).toBe(3);
    expect(() =>
      seeItPreview([], {
        knownTarget: () => true,
        fallbackTarget: null,
        isKnownKind: () => true,
      }),
    ).toThrow(/^This template cannot be shown: /);
  });

  it('says a version’s Bedrock count from the index, and nothing without one (B1503)', () => {
    expect(listedBedrockWords(version('1.0.0', { bedrock: { leftOut: 3, total: 12 } }))).toBe(
      'On Bedrock, 3 of its 12 things are left out.',
    );
    expect(listedBedrockWords(version('1.0.0', { bedrock: { leftOut: 0, total: 2 } }))).toBeNull();
    expect(listedBedrockWords(version('1.0.0'))).toBeNull();
    expect(listedBedrockWords(null)).toBeNull();
  });

  it('keeps the report link on main’s community repository', () => {
    const facts = readFileSync(
      join(__dirname, '..', '..', 'src', 'main', 'platform', 'plugin-catalogue-facts.ts'),
      'utf8',
    );
    const repository = /CATALOGUE_REPOSITORY = '([^']+)'/.exec(facts)?.[1];
    expect(COMMUNITY_ISSUES).toBe(`https://github.com/${repository}/issues`);
  });
});

describe('Get more’s two tabs (B1461)', () => {
  it('is Plugins alone where the window has no templates', async () => {
    renderGetMore(null);
    await screen.findByTestId('get-more-cards');
    expect(screen.queryByTestId('get-more-tabs')).toBeNull();
  });

  it('shows Plugins first, and Templates once chosen, by press or arrow key', async () => {
    const templates = fakeTemplates();
    renderGetMore(templates);
    expect(screen.getByTestId('get-more-tab-plugins').getAttribute('aria-selected')).toBe('true');
    await screen.findByTestId('get-more-cards');
    // The Templates tab asks main nothing until it is chosen.
    expect(templates.catalogue).not.toHaveBeenCalled();
    const user = userEvent.setup();
    screen.getByTestId('get-more-tab-plugins').focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByTestId('get-more-tab-templates').getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(screen.getByTestId('get-more-tab-templates'));
    await screen.findByTestId('get-more-templates-cards', {}, WAIT);
    expect(templates.catalogue).toHaveBeenCalledWith({ refresh: 'open' });
    await user.click(screen.getByTestId('get-more-tab-plugins'));
    expect(screen.getByTestId('get-more-cards')).toBeTruthy();
  });

  it('says the catalogue is not open yet on both tabs and asks the catalogue nothing', async () => {
    const templates = fakeTemplates({
      open: false,
      state: 'not-open',
      message: 'The catalogue is not open yet. You can still open a template from a file.',
      checkedAt: null,
      index: null,
      updates: [],
    });
    const plugins = renderGetMore(
      templates,
      {},
      fakePlugins(
        pluginsView({
          open: false,
          state: 'not-open',
          message: 'The catalogue of plugins is not open yet.',
          index: null,
        }),
      ),
    );
    expect((await screen.findByTestId('get-more-not-open')).textContent).toContain('not open yet');
    await openTemplatesTab();
    expect(
      (await screen.findByTestId('get-more-templates-not-open', {}, WAIT)).textContent,
    ).toContain('not open yet');
    expect(templates.cataloguePicture).not.toHaveBeenCalled();
    expect(templates.fromCatalogue).not.toHaveBeenCalled();
    expect(plugins.cataloguePicture).not.toHaveBeenCalled();
  });
});

describe('the Templates tab (B1461)', () => {
  it('shows a card with what it adds, where it works, the maker, the date and the licence', async () => {
    // A card's picture is asked for once the card is near the view: here, at once.
    const watched: Element[] = [];
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        private readonly told: (entries: { isIntersecting: boolean }[]) => void;
        constructor(told: (entries: { isIntersecting: boolean }[]) => void) {
          this.told = told;
        }
        observe(element: Element) {
          watched.push(element);
          this.told([{ isIntersecting: true }]);
        }
        disconnect() {}
      },
    );
    const templates = fakeTemplates();
    renderGetMore(templates, { tab: 'templates' });
    const card = await screen.findByTestId('get-more-template-ann.ruby-tiles', {}, WAIT);
    const body = within(card);
    expect(body.getByTestId('get-more-template-ann.ruby-tiles-card-title').textContent).toBe(
      'Ruby tiles',
    );
    expect(body.getByTestId('get-more-template-ann.ruby-tiles-card-adds').textContent).toContain(
      '1 block',
    );
    expect(
      body.getByTestId('get-more-template-ann.ruby-tiles-card-works-on').textContent,
    ).toContain('Java and Bedrock');
    expect(body.getByTestId('get-more-template-ann.ruby-tiles-card-by').textContent).toBe(
      'Made by Ann',
    );
    expect(body.getByTestId('get-more-template-ann.ruby-tiles-date').textContent).toBe(
      'Listed on 2026-12-12.',
    );
    expect(body.getByTestId('get-more-template-ann.ruby-tiles-card-licence').textContent).toContain(
      'CC BY 4.0',
    );
    // Its picture, by the hash the entry names (main keeps it).
    await waitFor(() =>
      expect(templates.cataloguePicture).toHaveBeenCalledWith({
        id: 'ann.ruby-tiles',
        version: '1.1.0',
      }),
    );
    expect(watched.length).toBe(4);
    const lamps = within(screen.getByTestId('get-more-template-bo.lamps'));
    expect(lamps.getByTestId('get-more-template-bo.lamps-card-scripts').textContent).toContain(
      'Has scripts',
    );
    expect(lamps.getByTestId('get-more-template-bo.lamps-card-works-on').textContent).toContain(
      'Java',
    );
    expect(lamps.getByTestId('get-more-template-bo.lamps-card-needs').textContent).toContain(
      'The plugin sample.tools (^1.0.0)',
    );
    // The index's Bedrock count (B1503): words where something is left out, none without it.
    expect(lamps.getByTestId('get-more-template-bo.lamps-bedrock').textContent).toBe(
      'On Bedrock, 1 of its 2 things are left out.',
    );
    expect(body.queryByTestId('get-more-template-ann.ruby-tiles-bedrock')).toBeNull();
    expect(screen.getByTestId('get-more-template-cy.gone-recalled').textContent).toBe(
      'Turned off by MCSuperMods: It broke worlds.',
    );
    expect(screen.getByTestId('get-more-template-di.old-not-working').textContent).toBe(
      'Does not work with MCSuperMods 9.9.0 yet.',
    );
  });

  it('filters with the app’s matcher and orders by name', async () => {
    renderGetMore(fakeTemplates(), { tab: 'templates' });
    await screen.findByTestId('get-more-templates-cards', {}, WAIT);
    const user = userEvent.setup();
    await user.selectOptions(screen.getByTestId('get-more-templates-order'), 'name');
    const ids = () =>
      [...screen.getByTestId('get-more-templates-cards').children].map((card) =>
        card.getAttribute('data-testid'),
      );
    expect(ids()[0]).toBe('get-more-template-bo.lamps');
    await user.type(screen.getByTestId('get-more-templates-filter'), 'amber');
    expect(ids()).toEqual(['get-more-template-bo.lamps']);
    await user.clear(screen.getByTestId('get-more-templates-filter'));
    await user.type(screen.getByTestId('get-more-templates-filter'), 'zzzz');
    expect(screen.getByTestId('get-more-templates-none').textContent).toBe('No template matches.');
  });

  it('says the catalogue is being updated over the kept list', async () => {
    renderGetMore(
      fakeTemplates(
        templatesView({
          state: 'updating',
          message: 'The catalogue is being updated; try again in a few minutes.',
        }),
      ),
      { tab: 'templates' },
    );
    expect((await screen.findByTestId('get-more-templates-updating', {}, WAIT)).textContent).toBe(
      'The catalogue is being updated; try again in a few minutes.',
    );
    expect(screen.getByTestId('get-more-template-ann.ruby-tiles')).toBeTruthy();
  });

  it('downloads a template on its page and draws it with See it within 2 s', async () => {
    const templates = fakeTemplates();
    const drawn = vi.fn();
    renderGetMore(templates, { tab: 'templates', onSeeItDrawn: drawn });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId('get-more-template-ann.ruby-tiles-open', {}, WAIT));
    expect(templates.fromCatalogue).toHaveBeenCalledWith({
      id: 'ann.ruby-tiles',
      version: '1.1.0',
    });
    const seeIt = await screen.findByTestId('see-it', {}, WAIT);
    expect(seeIt.getAttribute('data-target')).toBe(TARGET);
    expect(templates.openedEntries).toHaveBeenCalledWith({ handle: 'h-1.1.0' });
    await waitFor(() => expect(drawn).toHaveBeenCalled());
    expect(drawn.mock.calls[0]?.[0]).toBeLessThan(2000);
    // The page's own words: versions, Talk about it, the report link.
    expect(screen.getByTestId('get-more-template-talk').getAttribute('href')).toBe(
      'https://github.com/MEZTKING/MCSuperMods-Community/issues/7',
    );
    expect(screen.getByTestId('get-more-template-report').getAttribute('href')).toMatch(
      /^https:\/\/github\.com\/MEZTKING\/MCSuperMods-Community\/issues\/new\?title=/,
    );
    expect(screen.getByTestId('get-more-template-versions').querySelectorAll('li')).toHaveLength(2);
  });

  it('keeps it once with Keep it', async () => {
    const templates = fakeTemplates();
    renderGetMore(templates, { tab: 'templates', templateId: 'ann.ruby-tiles' });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId('get-more-template-keep', {}, WAIT));
    expect(templates.keep).toHaveBeenCalledWith({ handle: 'h-1.1.0' });
    expect((await screen.findByTestId('get-more-template-kept')).textContent).toBe(
      'It is in My templates now.',
    );
    expect((screen.getByTestId('get-more-template-keep') as HTMLButtonElement).disabled).toBe(true);
  });

  it('asks a name with Add to my mod, then adds it to the open mod', async () => {
    const templates = fakeTemplates();
    const add = vi.fn(async () => ['Added Ruby tiles: 2 things.']);
    render(
      <GetMore
        platform={fakePlugins()}
        overview={null}
        onStaged={() => undefined}
        templates={templates}
        tab="templates"
        templateId="ann.ruby-tiles"
      />,
    );
    const user = userEvent.setup();
    const button = await screen.findByTestId('get-more-template-add', {}, WAIT);
    // No mod open in this test: the door says so.
    expect((button as HTMLButtonElement).disabled).toBe(true);
    cleanup();
    const { TemplatePage } = await import('../../src/renderer/src/components/plugins/TemplatePage');
    const card = templateCards(INDEX, [])[0];
    if (card === undefined) throw new Error('no card');
    render(
      <TemplatePage
        card={card}
        index={INDEX}
        platform={templates}
        offline={false}
        picture={null}
        missing={[]}
        onBack={() => undefined}
        onKept={() => undefined}
        add={add}
        modOpen
        webgl={false}
      />,
    );
    await user.click(await screen.findByTestId('get-more-template-add', {}, WAIT));
    expect(templates.keep).toHaveBeenCalledTimes(1);
    await user.type(await screen.findByTestId('get-more-template-name'), 'Topaz');
    await user.click(screen.getByTestId('get-more-template-name-add'));
    expect(add).toHaveBeenCalledWith({ id: 'ann.ruby-tiles', version: '1.1.0' }, 'Topaz');
    expect((await screen.findByTestId('get-more-template-added')).textContent).toBe(
      'Added Ruby tiles: 2 things.',
    );
  });

  it('hands the kept template to the Add dialog when opened from there', async () => {
    const onAddTemplate = vi.fn();
    renderGetMore(fakeTemplates(), {
      tab: 'templates',
      templateId: 'ann.ruby-tiles',
      onAddTemplate,
    });
    const user = userEvent.setup();
    const { useUiStore } = await import('../../src/renderer/src/store/ui-store');
    useUiStore.setState({ snapshot: { project: {} } as never });
    await user.click(await screen.findByTestId('get-more-template-add', {}, WAIT));
    await waitFor(() => expect(onAddTemplate).toHaveBeenCalledWith(record('1.1.0')));
    useUiStore.setState({ snapshot: null });
  });

  it('says Update ready and what changed for an older version in My templates', async () => {
    const kept: TemplateListItem[] = [{ ...record('1.0.0'), recall: null }];
    renderGetMore(fakeTemplates(templatesView(), kept), { tab: 'templates' });
    const badge = await screen.findByTestId('get-more-template-ann.ruby-tiles-badge', {}, WAIT);
    expect(badge.textContent).toBe('Update ready');
    const user = userEvent.setup();
    await user.click(screen.getByTestId('get-more-template-ann.ruby-tiles-open'));
    const changes = await screen.findByTestId('get-more-template-changes');
    expect(changes.textContent).toContain('What changed since version 1.0.0');
    expect(changes.textContent).toContain('What changed in 1.1.0.');
  });

  it('downloads nothing for a recalled template or one the re-check marked', async () => {
    const templates = fakeTemplates();
    renderGetMore(templates, { tab: 'templates', templateId: 'cy.gone' });
    expect((await screen.findByTestId('get-more-template-recalled', {}, WAIT)).textContent).toBe(
      'Turned off by MCSuperMods: It broke worlds.',
    );
    const user = userEvent.setup();
    await user.click(screen.getByTestId('get-more-templates-back'));
    await user.click(screen.getByTestId('get-more-template-di.old-open'));
    expect((await screen.findByTestId('get-more-template-not-working')).textContent).toBe(
      'Does not work with MCSuperMods 9.9.0 yet.',
    );
    expect(templates.fromCatalogue).not.toHaveBeenCalled();
    expect(screen.queryByTestId('get-more-template-add')).toBeNull();
  });

  it('offers Get it for a needed plugin, which opens the Plugins tab at its page', async () => {
    renderGetMore(fakeTemplates(), { tab: 'templates', templateId: 'bo.lamps' });
    const user = userEvent.setup();
    const line = await screen.findByTestId('get-more-template-needs-sample.tools', {}, WAIT);
    expect(line.textContent).toContain('It needs the plugin Tools, which you do not have yet.');
    await user.click(screen.getByTestId('get-more-template-needs-sample.tools-get'));
    expect(screen.getByTestId('get-more-tab-plugins').getAttribute('aria-selected')).toBe('true');
    expect(await screen.findByTestId('get-more-page-sample.tools')).toBeTruthy();
  });

  it('opens at a template asked for by search', () => {
    requestGetMoreTemplates('ann.ruby-tiles');
    expect(takeGetMoreRequest()).toBeNull();
    expect(takeGetMoreTemplatesRequest()).toEqual({ id: 'ann.ruby-tiles' });
    expect(takeGetMoreTemplatesRequest()).toBeNull();
  });
});

describe('the Add dialog’s Get more templates… (B1461)', () => {
  it('opens Get more’s Templates and chooses the template added under My templates', async () => {
    const templates = fakeTemplates();
    const kept: TemplateListItem[] = [];
    templates.keep.mockImplementation(async () => {
      kept.push({ ...record('1.1.0'), recall: null });
      return { ok: true as const, record: record('1.1.0') };
    });
    templates.list.mockImplementation(async () => [...kept]);
    vi.stubGlobal('msm', {
      templates: { ...templates, picture: vi.fn(async () => null) },
      plugins: { ...fakePlugins(), state: vi.fn(async () => ({ plugins: [] })) },
    });
    const { useUiStore } = await import('../../src/renderer/src/store/ui-store');
    useUiStore.setState({ snapshot: { project: {} } as never });
    const target = (builtInTargets[0] as (typeof builtInTargets)[number]).target;
    render(
      <NewElementDialog
        namespaces={['demo']}
        templates={
          [
            {
              id: 'msm:block',
              kind: 'msm:block',
              title: 'Block',
              description: 'A block.',
              category: 'Blocks',
              data: () => ({}),
            },
          ] as never
        }
        kindDefault={() => undefined}
        target={target}
        onCancel={() => undefined}
        onSubmit={() => undefined}
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByTestId('new-element-get-more-templates'));
    const dialog = await screen.findByTestId('get-more-templates-dialog', {}, WAIT);
    await user.click(
      await within(dialog).findByTestId('get-more-template-ann.ruby-tiles-open', {}, WAIT),
    );
    await user.click(await within(dialog).findByTestId('get-more-template-add', {}, WAIT));
    await waitFor(() => expect(screen.queryByTestId('get-more-templates-dialog')).toBeNull());
    const chosen = (await screen.findByTestId(
      'my-template-ann.ruby-tiles',
      {},
      WAIT,
    )) as HTMLInputElement;
    expect(chosen.checked).toBe(true);
    useUiStore.setState({ snapshot: null });
  });
});
