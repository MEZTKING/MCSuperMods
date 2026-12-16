// @vitest-environment happy-dom
/**
 * The parts **About this mod**, **Its blocks, items and mobs** and **Its code** of **What this mod
 * does** (ADR 0151 D10; B1250): found by the page's registry, the card and the code of made-up
 * mods (Fabric with two Mixins, NeoForge, a jar with no assets), the jar read once for both parts
 * through main's opener, and a thing's fact opening its element. MSM's own names only.
 */

import type { Json } from '@msm/core';
import type { ModMeta } from '@msm/interop';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ModFileInfo, ModThings } from '../../src/renderer/src/bring-in/mod-things';
import { SOURCE_SETTING, type SourceRecord } from '../../src/renderer/src/bring-in/source-record';
import { WHATS_IN_MOD_PARTS } from '../../src/renderer/src/whats-in-mod/parts';
import { CODE_NOT_SHOWN_WORDS, ModCode } from '../../src/renderer/src/whats-in-mod/parts/code.part';
import {
  forgetModFileReadings,
  ModCard,
  type ModFileOpener,
  type ModFileState,
  ModThingsList,
  modRecordOf,
  useModFile,
} from '../../src/renderer/src/whats-in-mod/parts/mod.part';
import type { BringInOpened } from '../../src/shared/bring-in';

afterEach(() => {
  cleanup();
  forgetModFileReadings();
});

const RECORD: SourceRecord = {
  authors: ['MSM'],
  broughtIn: '2026-12-11T09:30:00.000Z',
  fileName: 'msm-amber.jar',
  kind: 'fabric-mod',
  licence: { id: 'MIT' },
  name: 'MSM Amber',
  sha512: 'c'.repeat(128),
};
const RECORD_JSON = RECORD as unknown as Json;

function meta(over: Partial<ModMeta>): ModMeta {
  return {
    loader: 'fabric',
    id: 'msm_amber',
    version: '2.0.0',
    name: 'MSM Amber',
    description: 'A mod MSM made up for its tests.',
    authors: ['MSM'],
    contact: { sources: 'https://example.invalid/amber-src', issues: 'javascript:alert(1)' },
    licences: ['MIT'],
    icon: null,
    environment: '*',
    entrypoints: [
      { kind: 'modmenu', classNames: ['msm.amber.Menu'] },
      { kind: 'main', classNames: ['msm.amber.Amber'] },
    ],
    mixins: [],
    accessWidener: 'msm_amber.accesswidener',
    depends: [
      { id: 'msm_glue', versions: ['>=1'] },
      { id: 'minecraft', versions: ['*'] },
    ],
    recommends: [],
    suggests: [],
    breaks: [{ id: 'msm_old', versions: ['<1'] }],
    jars: [],
    ...over,
  };
}

function fabricInfo(): ModFileInfo {
  return {
    mod: {
      meta: [meta({})],
      problems: [],
      mixinsCut: false,
      mixins: [
        {
          config: 'msm_amber.mixins.json',
          environment: null,
          package: 'msm.amber.mixin',
          unreadable: false,
          classes: [
            {
              name: 'ZombieMixin',
              side: 'both',
              targets: ['net.minecraft.world.entity.monster.Zombie'],
            },
            { name: 'BrokenMixin', side: 'both', targets: null },
          ],
        },
        {
          config: 'msm_amber.client.mixins.json',
          environment: 'client',
          package: 'msm.amber.mixin.client',
          unreadable: false,
          classes: [
            {
              name: 'TitleMixin',
              side: 'client',
              targets: ['net.minecraft.client.gui.screens.TitleScreen'],
            },
          ],
        },
      ],
    },
    nested: [{ path: 'META-INF/jars/msm-glue.jar', size: 2048 }],
    classes: 3,
    otherFiles: 0,
  };
}

const read = (info: ModFileInfo): ModFileState => ({ state: 'read', record: RECORD, info });

describe('the parts registry', () => {
  it('holds the card, the things and the code between Kept as is and Credit', () => {
    const order = WHATS_IN_MOD_PARTS.map((part) => part.id);
    const at = (id: string) => order.indexOf(id);
    expect(at('mod-card')).toBeGreaterThan(at('kept'));
    expect(at('mod-things')).toBeGreaterThan(at('mod-card'));
    expect(at('mod-code')).toBeGreaterThan(at('mod-things'));
    expect(at('credit')).toBeGreaterThan(at('mod-code'));
  });

  it('shows them only for a mod brought in whole', () => {
    const code = WHATS_IN_MOD_PARTS.find((part) => part.id === 'mod-code');
    const settings = { [SOURCE_SETTING]: RECORD_JSON };
    expect(modRecordOf({ settings })?.name).toBe('MSM Amber');
    expect(
      modRecordOf({
        settings: { [SOURCE_SETTING]: { ...(RECORD_JSON as object), kind: 'datapack' } as Json },
      }),
    ).toBe(undefined);
    const host = { project: { settings: {}, namespaces: [] } } as never;
    expect(code?.shows({} as never, host)).toBe(false);
  });
});

describe('About this mod', () => {
  it('shows a Fabric mod’s card with what it needs and Find on Modrinth', () => {
    render(<ModCard file={read(fabricInfo())} />);
    const card = screen.getByTestId('mod-card-meta');
    expect(within(card).getByText('MSM Amber')).toBeTruthy();
    expect(within(card).getByText('Its source code').getAttribute('href')).toBe(
      'https://example.invalid/amber-src',
    );
    // A link that is not a web address is left out.
    expect(within(card).queryByText('Report a problem')).toBeNull();
    expect(screen.queryByTestId('mod-card-loader')).toBeNull();
    const needs = within(screen.getByTestId('mod-card-needs')).getAllByTestId('mod-need');
    expect(needs.map((line) => line.textContent)).toEqual([
      'Minecraft',
      'Msm glue >=1Find on Modrinth',
    ]);
    expect(
      within(needs[1] as HTMLElement)
        .getByTestId('mod-need-find')
        .getAttribute('href'),
    ).toBe('https://modrinth.com/mods?q=msm_glue');
    expect(screen.getByTestId('mod-card-breaks').textContent).toContain('Msm old');
  });

  it('gives a NeoForge mod no line where Play runs it, and the reason where it cannot', () => {
    const info = fabricInfo();
    const neo = read({
      ...info,
      mod: { ...info.mod, mixins: [], meta: [meta({ loader: 'neoforge', id: 'msm_neo' })] },
    });
    const { unmount } = render(
      <ModCard file={neo} target={{ mcVersion: '99.0', neoforge: 'beta' }} />,
    );
    expect(screen.queryByTestId('mod-card-loader')).toBeNull();
    expect(screen.getByTestId('mod-card-meta').textContent).toContain('A NeoForge mod.');
    unmount();
    render(<ModCard file={neo} target={{ mcVersion: '1.90.1' }} />);
    expect(screen.getByTestId('mod-card-loader').textContent).toBe(
      'This is a NeoForge mod: MSM shows and changes its files; NeoForge has no build for Minecraft 1.90.1 yet, so test your changes in a NeoForge game.',
    );
  });

  it('gives a Forge mod’s line', () => {
    const info = fabricInfo();
    render(
      <ModCard
        file={read({
          ...info,
          mod: { ...info.mod, mixins: [], meta: [meta({ loader: 'forge', id: 'msm_forged' })] },
        })}
      />,
    );
    expect(screen.getByTestId('mod-card-loader').textContent).toBe(
      'This is a Forge mod: MSM shows and changes its files; Play runs Fabric and NeoForge mods only, so test your changes in a Forge game.',
    );
  });

  it('says so when no copy of the original was kept', () => {
    render(<ModCard file={{ state: 'no-copy', record: RECORD }} />);
    expect(screen.getByTestId('mod-card-unread').textContent).toBe(
      'No copy of the original was kept, so its own description cannot be shown.',
    );
  });
});

describe('Its code', () => {
  it('lists entry points, Mixins in words, the access widener and nested jars, and the source link', () => {
    render(<ModCode file={read(fabricInfo())} />);
    expect(screen.getByTestId('mod-code-not-shown').textContent).toBe(CODE_NOT_SHOWN_WORDS);
    expect(screen.getByTestId('mod-code-source').getAttribute('href')).toBe(
      'https://example.invalid/amber-src',
    );
    expect(screen.getAllByTestId('mod-code-entry').map((each) => each.textContent)).toEqual([
      'When the game starts, on players’ computers and on servers: Amber',
      'For Mod Menu, when you have it: Menu',
    ]);
    const mixins = screen.getAllByTestId('mod-code-mixin');
    expect(within(mixins[0] as HTMLElement).getByText('Changes how zombies work')).toBeTruthy();
    expect(mixins[0]?.textContent).toContain('1 Mixin could not be read for what it changes.');
    expect(mixins[1]?.textContent).toContain('On players’ computers only:');
    expect(
      within(mixins[1] as HTMLElement).getByText('Changes how the title screen works'),
    ).toBeTruthy();
    expect(screen.getByTestId('mod-code-widener').textContent).toContain('msm_amber.accesswidener');
    expect(screen.getByTestId('mod-code-nested-jar').textContent).toBe('msm-glue.jar (2 KB)');
    // No ids in the default view: the Mixin classes' names wait under More options.
    expect(screen.queryByText(/ZombieMixin/)).toBeNull();
  });

  it('says a jar with no classes has everything in its files', () => {
    const info = fabricInfo();
    render(
      <ModCode
        file={read({
          ...info,
          classes: 0,
          nested: [],
          mod: {
            ...info.mod,
            mixins: [],
            meta: [meta({ entrypoints: [], accessWidener: null, contact: {} })],
          },
        })}
      />,
    );
    expect(screen.getByTestId('mod-code-classes').textContent).toBe(
      'It holds no Java classes: everything it does is in its files.',
    );
    expect(screen.queryByTestId('mod-code-source')).toBeNull();
    expect(screen.queryByTestId('mod-code-mixins')).toBeNull();
  });
});

describe('reading the jar', () => {
  function opened(): BringInOpened {
    return {
      handle: 'pack-1',
      name: RECORD.fileName,
      source: 'archive',
      fileBytes: 10,
      sha512: RECORD.sha512,
      sha1: 'd'.repeat(40),
      identity: { kind: 'fabric-mod', hasPackMeta: false, hasData: false, hasAssets: false },
      rootPrefix: '',
      packMeta: null,
      mod: fabricInfo().mod,
      entries: [
        { path: 'msm/amber/Amber.class', size: 4, kind: 'class', nested: false, tooLarge: false },
      ],
      junk: [],
      outside: [],
      totalBytes: 4,
      originalKeepable: true,
    };
  }

  function Both(props: { opener: ModFileOpener }) {
    const host = {
      project: { settings: { [SOURCE_SETTING]: RECORD_JSON }, namespaces: [] } as never,
      root: '/msm/mods/amber',
    };
    const card = useModFile(host, props.opener);
    const code = useModFile(host, props.opener);
    return (
      <>
        <ModCard file={card} />
        <ModCode file={code} />
      </>
    );
  }

  it('opens the copy of the original once for both parts and closes it', async () => {
    const opener = {
      open: vi.fn(async () => ({ ok: true as const, opened: opened() })),
      close: vi.fn(async () => undefined),
    };
    render(<Both opener={opener} />);
    await waitFor(() => expect(screen.getByTestId('mod-code').dataset.state).toBe('read'));
    expect(screen.getByTestId('mod-card').dataset.state).toBe('read');
    expect(opener.open).toHaveBeenCalledTimes(1);
    expect(opener.open).toHaveBeenCalledWith('/msm/mods/amber/original/msm-amber.jar');
    expect(opener.close).toHaveBeenCalledWith('pack-1');
    expect(screen.getByTestId('mod-code-classes').textContent).toBe('It holds 1 Java class.');
  });

  it('says why when the copy cannot be opened', async () => {
    const opener = {
      open: vi.fn(async () => ({
        ok: false as const,
        cancelled: false,
        reason: 'That file or folder is no longer there.',
        kind: null,
      })),
      close: vi.fn(async () => undefined),
    };
    render(<Both opener={opener} />);
    await waitFor(() => expect(screen.getByTestId('mod-card').dataset.state).toBe('unreadable'));
    expect(screen.getByTestId('mod-card-unread').textContent).toContain(
      'That file or folder is no longer there.',
    );
    expect(opener.close).not.toHaveBeenCalled();
  });
});

describe('Its blocks, items and mobs', () => {
  it('opens the element a fact names', async () => {
    const things: ModThings = {
      blocks: [
        {
          key: 'block amber:amber_ore',
          kind: 'block',
          id: 'amber:amber_ore',
          name: 'Amber ore',
          facts: [
            {
              sentence: 'Its look in the world: a block state.',
              open: [{ id: 'amber:amber_ore', kind: 'minecraft:block_definition' }],
            },
          ],
          inCode:
            'How hard it is to break, how it stands up to explosions and what it does are set in its code.',
        },
      ],
      items: [],
      mobs: [],
    };
    const onOpen = vi.fn();
    render(<ModThingsList things={things} onOpen={onOpen} />);
    expect(screen.getByTestId('mod-things-blocks').textContent).toContain('Blocks (1)');
    expect(screen.queryByTestId('mod-things-items')).toBeNull();
    await userEvent.click(screen.getByTestId('mod-thing-open'));
    expect(onOpen).toHaveBeenCalledWith({
      id: 'amber:amber_ore',
      kind: 'minecraft:block_definition',
    });
  });
});
