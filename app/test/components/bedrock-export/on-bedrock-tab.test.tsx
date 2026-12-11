// @vitest-environment happy-dom
/**
 * The **On Bedrock** tab (ADR 0155 D12; B1313): offered beside **In Java** for a kind with a
 * Bedrock lowering when the window has the channels; the status line's three states from fake
 * answers; each part view from a fake answer (a block's faces, an item's components, a recipe's
 * slots, a loot table's pools, a function side by side, a structure's changed blocks over the
 * Java view, the words, the sounds, the files); an edit asked again and a stale answer dropped.
 * A fake platform, a fake session and a made-up mod only.
 */
import type { Element, Project } from '@msm/core';
import type {
  BedrockAddonFacts,
  BedrockLeftOut,
  BedrockLowering,
  ElementKind,
  TargetFacts,
} from '@msm/plugin-api';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearBedrockFacts } from '../../../src/renderer/src/components/bedrock-export/gather';
import OnBedrockTabs, {
  type OnBedrockSession,
} from '../../../src/renderer/src/components/bedrock-export/OnBedrockTab';
import type { ResourceFolders } from '../../../src/renderer/src/preview/model-chain';
import { PreviewPanel } from '../../../src/renderer/src/preview/PreviewPanel';
import type {
  BedrockExportPlatform,
  BedrockExportPreviewAnswer,
  BedrockExportPreviewFile,
  BedrockExportPreviewRequest,
} from '../../../src/shared/bedrock-export';
import { expectPlain } from '../plain-sweep';

afterEach(() => {
  cleanup();
  delete (globalThis as { msm?: unknown }).msm;
});
beforeEach(() => clearBedrockFacts());

const folders: ResourceFolders = {
  atlases: 'atlases',
  block_definition: 'blockstates',
  font: 'font',
  item_definition: 'items',
  lang: 'lang',
  model: 'models',
  sounds_file: 'sounds.json',
  textures: 'textures',
};

const FACTS = {
  identifiers: {
    pattern: '^[a-z0-9_]+$',
    replaced: ['-', '.', '/'],
    replacement: '_',
    reserved: ['minecraft'],
    maxLength: null,
  },
} as unknown as BedrockAddonFacts;

type Answer = Extract<BedrockExportPreviewAnswer, { ok: true }>;

const el = (kind: string, id: string, data: unknown = {}): Element =>
  ({ kind, id, data }) as unknown as Element;

function mod(elements: Element[]): Project {
  return {
    formatVersion: 1,
    name: 'Ruby Mod',
    namespaces: [{ name: 'ruby_mod', elements, assets: [] }],
    targets: ['mc-26.3'],
    plugins: [],
    settings: {},
  } as unknown as Project;
}

/** A session whose every kind lowers to `lowering`. */
function session(lowering: BedrockLowering = { files: [], entries: [], leftOut: [] }) {
  const kind = { lowerBedrock: () => lowering } as unknown as ElementKind;
  return {
    target: { id: 'mc-26.3' },
    availableTargets: [{ id: 'mc-26.3' } as TargetFacts],
    registry: { get: () => kind },
    kindPlugins: new Map<string, string>(),
    externalPlugins: [],
  } satisfies OnBedrockSession;
}

function answerOf(
  element: Element,
  status: 'goes' | 'changes' | 'left-out' | 'carried',
  files: BedrockExportPreviewFile[] = [],
  leftOut: BedrockLeftOut[] = [],
): Answer {
  return {
    ok: true,
    element: {
      id: element.id,
      kind: element.kind,
      name: 'Thing',
      bedrockId: element.id,
      part: 'other',
      status,
    },
    files,
    leftOut,
  };
}

function platform(
  answer: (request: BedrockExportPreviewRequest) => Promise<BedrockExportPreviewAnswer>,
): BedrockExportPlatform & { asked: BedrockExportPreviewRequest[] } {
  const asked: BedrockExportPreviewRequest[] = [];
  return {
    asked,
    facts: vi.fn(async () => ({ ok: true as const, facts: FACTS })),
    plan: vi.fn(),
    build: vi.fn(),
    previewElement: vi.fn(async (request: BedrockExportPreviewRequest) => {
      asked.push(request);
      return await answer(request);
    }),
    openInMinecraft: vi.fn(),
    showInFolder: vi.fn(),
  } as unknown as BedrockExportPlatform & { asked: BedrockExportPreviewRequest[] };
}

function show(
  element: Element,
  fake: BedrockExportPlatform,
  options: { lowering?: BedrockLowering; java?: React.ReactNode; project?: Project } = {},
) {
  const view = (project: Project, shown: Element) => (
    <OnBedrockTabs
      project={project}
      element={shown}
      terrainSession={session(options.lowering)}
      platform={fake}
      java={options.java ?? <p data-testid="java-view">The Java view</p>}
      readProjectAsset={async () => null}
      folders={folders}
      webgl={false}
    />
  );
  const result = render(view(options.project ?? mod([element]), element));
  fireEvent.click(screen.getByTestId('preview-tab-bedrock'));
  return {
    ...result,
    again: (project: Project, shown: Element) => result.rerender(view(project, shown)),
  };
}

const status = () => screen.findByTestId('on-bedrock-status');

describe('the tabs', () => {
  it('shows In Java first, then On Bedrock with the element asked of main', async () => {
    const lamp = el('msm:block', 'ruby_mod:ruby_lamp');
    const fake = platform(async () => answerOf(lamp, 'goes'));
    render(
      <OnBedrockTabs
        project={mod([lamp])}
        element={lamp}
        terrainSession={session()}
        platform={fake}
        java={<p data-testid="java-view">The Java view</p>}
        readProjectAsset={async () => null}
        folders={folders}
        webgl={false}
      />,
    );
    expect(screen.getByTestId('java-view')).toBeTruthy();
    expect(screen.getByTestId('preview-tab-java').getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByTestId('preview-tab-bedrock'));
    expect((await status()).dataset.status).toBe('goes');
    expect(screen.queryByTestId('java-view')).toBeNull();
    expect(fake.asked[0]?.element).toEqual({ id: lamp.id, kind: lamp.kind });
    expect(fake.asked[0]?.elements.map((item) => item.element.id)).toEqual([lamp.id]);
    fireEvent.click(screen.getByTestId('preview-tab-java'));
    expect(screen.getByTestId('java-view')).toBeTruthy();
  });

  it('is offered by the preview only for a kind with a Bedrock lowering and the channels', () => {
    const lamp = el('msm:block', 'ruby_mod:ruby_lamp');
    const fake = platform(async () => answerOf(lamp, 'goes'));
    const panel = (lowers: boolean) => (
      <PreviewPanel
        project={mod([lamp])}
        element={lamp}
        previewKind={undefined}
        folders={folders}
        readProjectAsset={async () => null}
        vanilla={null}
        onSetup={vi.fn()}
        webgl={false}
        terrainSession={
          {
            ...session(),
            registry: { get: () => (lowers ? { lowerBedrock: () => ({}) } : {}) },
          } as never
        }
      />
    );
    const { rerender } = render(panel(true));
    expect(screen.queryByTestId('preview-tabs')).toBeNull();
    (globalThis as { msm?: unknown }).msm = { bedrockExport: fake };
    rerender(panel(false));
    expect(screen.queryByTestId('preview-tabs')).toBeNull();
    rerender(panel(true));
    return waitFor(() => expect(screen.getByTestId('preview-tabs')).toBeTruthy());
  });
});

describe('the status line', () => {
  it('says goes with changes with its list, and left out with its reason', async () => {
    const lamp = el('msm:block', 'ruby_mod:ruby_lamp');
    const glow: BedrockLeftOut = {
      element: lamp,
      part: 'its glow',
      reason: 'no-component',
      words: 'Bedrock has no glow for it.',
    };
    const changes = show(
      lamp,
      platform(async () => answerOf(lamp, 'changes', [], [glow])),
    );
    expect((await status()).dataset.status).toBe('changes');
    expect(screen.getByTestId('on-bedrock-status-words').textContent).toBe('Goes with changes');
    expect(screen.getByTestId('on-bedrock-status-lines').textContent).toBe(
      'Its glow: Bedrock has no glow for it.',
    );
    expectPlain(changes.container);
    changes.unmount();

    const door = el('msm:block', 'ruby_mod:ruby_door');
    const whole: BedrockLeftOut = {
      element: door,
      reason: 'needs-code',
      words: 'Doors need code on Bedrock.',
    };
    show(
      door,
      platform(async () => answerOf(door, 'left-out', [], [whole])),
    );
    expect((await status()).dataset.status).toBe('left-out');
    expect(screen.getByTestId('on-bedrock-status-words').textContent).toBe('Left out');
    expect(screen.getByTestId('on-bedrock-status-lines').textContent).toBe(
      'Doors need code on Bedrock.',
    );
  });

  it('says what main could not do', async () => {
    const lamp = el('msm:block', 'ruby_mod:ruby_lamp');
    show(
      lamp,
      platform(async () => ({ ok: false, code: 'no-facts', message: 'No Bedrock facts.' })),
    );
    expect((await screen.findByTestId('on-bedrock-failed')).textContent).toContain(
      'No Bedrock facts.',
    );
  });
});

const text = (pack: 'behaviour' | 'resources', path: string, json: unknown) => ({
  pack,
  path,
  text: JSON.stringify(json),
});

describe('the part views', () => {
  it('a block: its faces, without drawing when WebGL is off', async () => {
    const kiln = el('msm:block', 'ruby_mod:ruby_kiln');
    const block = text('behaviour', 'blocks/ruby_mod/ruby_kiln.json', {
      'minecraft:block': {
        components: {
          'minecraft:geometry': 'minecraft:geometry.full_block',
          'minecraft:material_instances': {
            '*': { texture: 'ruby_mod:block_kiln_side' },
            up: { texture: 'ruby_mod:block_kiln_top' },
          },
        },
      },
    });
    show(
      kiln,
      platform(async () => answerOf(kiln, 'goes', [block])),
    );
    const faces = await screen.findByTestId('on-bedrock-faces');
    expect(within(faces).getAllByRole('listitem')[0]?.textContent).toBe('Top: block kiln top');
    expect(within(faces).getAllByRole('listitem')[2]?.textContent).toBe('North: block kiln side');
    expect(screen.getByTestId('on-bedrock-no-webgl')).toBeTruthy();
  });

  it('an item: its components in words', async () => {
    const sword = el('msm:item', 'ruby_mod:ruby_sword');
    const item = text('behaviour', 'items/ruby_mod/ruby_sword.json', {
      'minecraft:item': {
        components: { 'minecraft:max_stack_size': 1, 'minecraft:damage': 6 },
      },
    });
    show(
      sword,
      platform(async () => answerOf(sword, 'goes', [item])),
    );
    const list = await screen.findByTestId('on-bedrock-components');
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((row) => row.textContent),
    ).toEqual(['Damage: 6', 'Max stack size: 1']);
  });

  it('a recipe: the grid and Bedrock’s names', async () => {
    const recipe = el('minecraft:recipe', 'ruby_mod:ruby_block', {
      type: 'minecraft:crafting_shaped',
      pattern: ['RR', 'RR'],
      key: { R: 'ruby_mod:ruby' },
      result: { id: 'ruby_mod:ruby_block', count: 1 },
    });
    const file = text('behaviour', 'recipes/ruby_mod/ruby_block.json', {
      'minecraft:recipe_shaped': {
        key: { R: { item: 'ruby_mod:ruby' } },
        result: { item: 'ruby_mod:ruby_block' },
      },
    });
    show(
      recipe,
      platform(async () => answerOf(recipe, 'goes', [file])),
    );
    const slots = await screen.findByTestId('on-bedrock-slots');
    expect(
      within(slots)
        .getAllByRole('listitem')
        .map((row) => row.textContent),
    ).toEqual(['R: ruby_mod:ruby', 'Makes: ruby_mod:ruby_block']);
  });

  it('a loot table: its pools, and Roll it said when every part carried', async () => {
    const loot = el('minecraft:loot_table', 'ruby_mod:blocks/ruby_lamp');
    const file = text('behaviour', 'loot_tables/ruby_mod/blocks/ruby_lamp.json', {
      pools: [{ rolls: 1, entries: [{ type: 'item', name: 'ruby_mod:ruby_lamp' }] }],
    });
    show(
      loot,
      platform(async () => answerOf(loot, 'goes', [file])),
    );
    expect((await screen.findByTestId('on-bedrock-pools')).textContent).toBe(
      'Pool 1: one roll of ruby lamp.',
    );
    expect(screen.getByTestId('on-bedrock-roll-it')).toBeTruthy();
  });

  it('a function: its lines side by side, and the lines that do not carry marked', async () => {
    const greet = el('minecraft:function', 'ruby_mod:greet', {
      lines: ['say Hello', 'give @p minecraft:diamond 1'],
    });
    const file = {
      pack: 'behaviour' as const,
      path: 'functions/ruby_mod/greet.mcfunction',
      text: 'say Hello\ngive @p diamond\n',
    };
    const goes = show(
      greet,
      platform(async () => answerOf(greet, 'goes', [file])),
    );
    await screen.findByTestId('on-bedrock-function');
    expect(screen.getAllByTestId('on-bedrock-line').map((row) => row.dataset.mark)).toEqual([
      'goes',
      'changed',
    ]);
    expect(screen.getAllByTestId('on-bedrock-line')[1]?.textContent).toContain('give @p diamond');
    goes.unmount();

    const line: BedrockLeftOut = {
      element: greet,
      part: 'line 2',
      reason: 'no-command',
      words: 'Bedrock has no form of this command.',
    };
    show(
      greet,
      platform(async () =>
        answerOf(
          greet,
          'left-out',
          [],
          [{ element: greet, reason: 'no-command', words: 'A line of it does not carry.' }, line],
        ),
      ),
    );
    await screen.findByTestId('on-bedrock-function');
    const rows = screen.getAllByTestId('on-bedrock-line');
    expect(rows.map((row) => row.dataset.mark)).toEqual(['unchecked', 'left-out']);
    expect(rows[1]?.textContent).toContain('Bedrock has no form of this command.');
  });

  it('a structure: the Java building view with the blocks that change', async () => {
    const hut = el('minecraft:structure_template', 'ruby_mod:ruby_hut');
    const change: BedrockLeftOut = {
      element: hut,
      part: 'its blocks of minecraft:test_block',
      reason: 'missing-name',
      words: '2 blocks of minecraft:test_block become air: Bedrock has no such block.',
    };
    show(
      hut,
      platform(async () => answerOf(hut, 'changes', [], [change])),
    );
    expect((await screen.findByTestId('on-bedrock-block-changes')).textContent).toBe(change.words);
    expect(screen.getByTestId('java-view')).toBeTruthy();
  });

  it('words and sounds from the lowering, and other kinds’ files', async () => {
    const lang = el('minecraft:lang', 'ruby_mod:en_us');
    const words = show(
      lang,
      platform(async () => answerOf(lang, 'goes')),
      {
        lowering: {
          files: [],
          entries: [
            { kind: 'language', pack: 'resources', code: 'en_US', key: 'k', text: 'Ruby lamp' },
            { kind: 'language', pack: 'resources', code: 'de_DE', key: 'k', text: 'Rubinlampe' },
          ],
          leftOut: [],
        },
      },
    );
    const languages = await screen.findAllByTestId('on-bedrock-language');
    expect(languages.map((section) => section.textContent)).toEqual([
      'de_DERubinlampe',
      'en_USRuby lamp',
    ]);
    words.unmount();

    const sounds = el('minecraft:sounds', 'ruby_mod:sounds');
    const heard = show(
      sounds,
      platform(async () => answerOf(sounds, 'goes')),
      {
        lowering: {
          files: [],
          entries: [
            {
              kind: 'sound',
              event: 'ruby_mod.boar.grunt',
              definition: { sounds: [{ name: 'assets/ruby_mod/sounds/boar/grunt.ogg' }] },
            },
          ],
          leftOut: [],
        },
      },
    );
    expect((await screen.findByTestId('on-bedrock-sound')).textContent).toContain(
      'ruby_mod.boar.grunt',
    );
    expect(screen.getByTestId('on-bedrock-play')).toBeTruthy();
    heard.unmount();

    const tick = el('minecraft:tag/function', 'minecraft:tick');
    show(
      tick,
      platform(async () =>
        answerOf(tick, 'goes', [text('behaviour', 'functions/tick.json', { values: ['a'] })]),
      ),
    );
    expect((await screen.findByTestId('on-bedrock-files')).textContent).toContain(
      'functions/tick.json',
    );
  });
});

describe('following edits', () => {
  it('asks again after an edit and drops an answer a newer one overtook', async () => {
    const lamp = el('msm:block', 'ruby_mod:ruby_lamp');
    const release: ((answer: Answer) => void)[] = [];
    const fake = platform(
      () =>
        new Promise<BedrockExportPreviewAnswer>((resolve) => {
          release.push(resolve);
        }),
    );
    const shown = show(lamp, fake);
    await waitFor(() => expect(release).toHaveLength(1));
    // An edit: the mod changes while the first answer is still on its way.
    const edited = el('msm:block', 'ruby_mod:ruby_lamp', { light: 15 });
    shown.again(mod([edited]), edited);
    await waitFor(() => expect(release).toHaveLength(2));
    await act(async () => {
      release[1]?.(answerOf(edited, 'goes'));
    });
    expect((await status()).dataset.status).toBe('goes');
    // The older answer comes back last and is dropped.
    await act(async () => {
      release[0]?.(
        answerOf(
          lamp,
          'left-out',
          [],
          [{ element: lamp, reason: 'needs-code', words: 'Old answer.' }],
        ),
      );
    });
    expect((await status()).dataset.status).toBe('goes');
    expect(screen.getByTestId('on-bedrock').dataset.answerMs).toBeDefined();
  });
});
