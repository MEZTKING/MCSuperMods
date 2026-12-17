// @vitest-environment happy-dom
/**
 * My templates in use (ADR 0161 D4, D5, D7; B1460): the Add dialog's **My templates** group (and
 * a dialog with none unchanged), the card of **Open a template…** headed "Not checked by
 * MCSuperMods", Settings > **Templates** with **Save as a file…**, **Share it…** (the sentence,
 * and no request made by the window) and **Remove**, the window's drop rule, and Bring in's
 * dialog handing a template `.zip` over. Templates are made up from MSM's own words.
 */

import type { TemplateManifest } from '@msm/core/template';
import { builtInTargets } from '@msm/targets';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { isBringInFile } from '../../src/renderer/src/components/bring-in/open';
import { NewElementDialog } from '../../src/renderer/src/components/NewElementDialog';
import { OpenTemplateCard } from '../../src/renderer/src/components/templates/OpenTemplateCard';
import { isTemplateFile } from '../../src/renderer/src/components/templates/open';
import TemplatesPage from '../../src/renderer/src/components/templates/TemplatesPage';
import { useUiStore } from '../../src/renderer/src/store/ui-store';
import { countWords, templateCardLines } from '../../src/renderer/src/templates/use/card';
import { USE_WORDS } from '../../src/renderer/src/templates/use/words';
import type {
  TemplateListItem,
  TemplateOpened,
  TemplatesPlatform,
} from '../../src/shared/templates';
import { LAZY_CHUNK_TIMEOUT_MS, PRELOAD_TIMEOUT_MS, preloadChunks } from './lazy-chunks';

const addFromDialog = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('../../src/renderer/src/templates/use/add-mine', () => ({ addFromDialog }));

/** A lazy chunk's first commit waits for React's fallback throttle (`lazy-chunks.ts`). */
const WAIT = { timeout: LAZY_CHUNK_TIMEOUT_MS };

const target = (builtInTargets[0] as (typeof builtInTargets)[number]).target;

const MANIFEST: TemplateManifest = {
  formatVersion: 1,
  id: 'ann.ruby-tools',
  title: 'Ruby tools',
  description: 'A ruby block with its item.',
  category: 'Blocks',
  version: '1.0.0',
  author: 'Ann',
  licence: 'CC-BY-4.0',
  madeWith: '9.9.0',
  targets: ['mc-26.3', 'mc-26.4'],
  editions: ['java'],
  plugins: {},
  elements: { 'msm:block': 1, 'msm:item': 1, 'minecraft:loot_table': 2 },
  hasScripts: true,
};

const ITEM: TemplateListItem = {
  id: MANIFEST.id,
  version: MANIFEST.version,
  sha256: 'a'.repeat(64),
  size: 1234,
  source: 'made-here',
  from: null,
  savedAt: '2026-12-17T00:00:00.000Z',
  manifest: MANIFEST,
  hasPicture: false,
  recall: null,
};

const OPENED: TemplateOpened = {
  handle: 'h1',
  fileName: 'ann.ruby-tools-1.0.0.zip',
  sha256: 'b'.repeat(64),
  size: 1234,
  source: 'file',
  manifest: MANIFEST,
  picture: null,
  kept: false,
};

function platform(list: TemplateListItem[] = [ITEM]) {
  return {
    list: vi.fn(async () => list),
    picture: vi.fn(async () => null),
    read: vi.fn(),
    save: vi.fn(),
    remove: vi.fn(async () => {}),
    saveAsFile: vi.fn(async () => ({
      ok: true as const,
      path: '/out/ann.ruby-tools-1.0.0.msmtemplate',
    })),
    share: vi.fn(async () => ({
      ok: true as const,
      path: '/out/ann.ruby-tools-1.0.0.zip',
      address: 'https://github.com/x/issues/new?template=share-a-template.yml&title=Ruby+tools',
    })),
    openFile: vi.fn(async () => ({ ok: true as const, opened: OPENED })),
    openedEntries: vi.fn(),
    keep: vi.fn(async () => ({ ok: true as const, record: { ...ITEM, source: 'file' } as never })),
    catalogue: vi.fn(),
    cataloguePicture: vi.fn(),
    fromCatalogue: vi.fn(),
  } satisfies Record<keyof TemplatesPlatform, unknown>;
}

// The group is a lazy chunk: loaded once here, so each test's dialog shows it on its first commit.
beforeAll(async () => {
  await preloadChunks(() => import('../../src/renderer/src/components/templates/MyTemplatesGroup'));
}, PRELOAD_TIMEOUT_MS);

beforeEach(() => {
  window.msmMoreOptionsOpen = true;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  addFromDialog.mockClear();
  useUiStore.setState({ lastNamespace: null });
  window.msmMoreOptionsOpen = false;
  localStorage.clear();
});

const TEMPLATES = [
  {
    id: 'msm:block',
    kind: 'msm:block',
    title: 'Block',
    description: 'A block.',
    category: 'Blocks',
    data: () => ({}),
  },
] as never;

function renderAdd(onSubmit = vi.fn(), onCancel = vi.fn()) {
  render(
    <NewElementDialog
      namespaces={['demo']}
      templates={TEMPLATES}
      kindDefault={() => undefined}
      target={target}
      onCancel={onCancel}
      onSubmit={onSubmit}
    />,
  );
  return { onSubmit, onCancel };
}

describe('the card’s words (B1460)', () => {
  it('says what a template adds, where it works, what it needs, its maker and licence', () => {
    const lines = templateCardLines(MANIFEST);
    expect(lines.adds).toEqual(['2 loot tables', '1 block', '1 item']);
    expect(lines.worksOn).toEqual(['Java', 'Minecraft 26.3, 26.4']);
    expect(lines.needs).toEqual([USE_WORDS.needsNothing]);
    expect(lines.by).toBe('Made by Ann');
    expect(lines.licence).toMatch(/^CC BY 4\.0: use it in your mods and credit the maker/);
    expect(lines.hasScripts).toBe(true);
    expect(countWords('minecraft:tag/block', 3)).toBe('3 blocks');
    expect(countWords('msm:entity', 2)).toBe('2 entities');
    expect(
      templateCardLines({ ...MANIFEST, editions: ['java', 'bedrock'], plugins: { x: '^1.0.0' } }),
    ).toMatchObject({
      worksOn: ['Java and Bedrock', 'Minecraft 26.3, 26.4'],
      needs: ['The plugin x (^1.0.0)'],
    });
  });
});

describe('the Add dialog’s My templates (B1460)', () => {
  it('is unchanged with no templates', async () => {
    const templates = platform([]);
    vi.stubGlobal('msm', { templates });
    renderAdd();
    await waitFor(() => expect(templates.list).toHaveBeenCalled(), WAIT);
    expect(screen.queryByTestId('template-group-my-templates')).toBeNull();
    expect(screen.getByTestId('new-element-count').textContent).toBe('(1)');
  });

  it('is unchanged where the window has no templates', () => {
    renderAdd();
    expect(screen.queryByTestId('template-group-my-templates')).toBeNull();
  });

  it('shows My templates first, and Create adds the chosen one under the name typed', async () => {
    const templates = platform();
    vi.stubGlobal('msm', { templates });
    const { onSubmit, onCancel } = renderAdd();
    const group = await screen.findByTestId('template-group-my-templates', {}, WAIT);
    expect(within(group).getByText('My templates')).toBeTruthy();
    // At the top: before the built-in groups.
    const first = screen.getByTestId('kind-picker').querySelector('fieldset');
    expect(first?.getAttribute('data-testid')).toBe('template-group-my-templates');
    const user = userEvent.setup();
    await user.click(screen.getByTestId('my-template-ann.ruby-tools'));
    await user.type(screen.getByTestId('new-element-name'), 'Topaz');
    await user.click(screen.getByTestId('new-element-dialog-submit'));
    await waitFor(() => expect(onCancel).toHaveBeenCalled());
    expect(addFromDialog).toHaveBeenCalledWith({
      ref: { id: 'ann.ruby-tools', version: '1.0.0' },
      name: 'Topaz',
      namespace: 'demo',
    });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('says why adding failed and stays open', async () => {
    vi.stubGlobal('msm', { templates: platform() });
    addFromDialog.mockRejectedValueOnce(new Error('Enter a name for it, for example "Ruby".'));
    const { onCancel } = renderAdd();
    const user = userEvent.setup();
    await user.click(await screen.findByTestId('my-template-ann.ruby-tools', {}, WAIT));
    await user.click(screen.getByTestId('new-element-dialog-submit'));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Enter a name for it, for example "Ruby".',
    );
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('leaves a recalled version out', async () => {
    const templates = platform([
      { ...ITEM, recall: { reason: 'It breaks worlds.', date: '2026-12-16', note: null } },
    ]);
    vi.stubGlobal('msm', { templates });
    renderAdd();
    await waitFor(() => expect(templates.list).toHaveBeenCalled(), WAIT);
    expect(screen.queryByTestId('template-group-my-templates')).toBeNull();
  });
});

describe('Open a template… (B1460)', () => {
  it('shows a file’s card headed "Not checked by MCSuperMods", and Keep it keeps it', async () => {
    const templates = platform();
    const onKept = vi.fn();
    const onClose = vi.fn();
    render(
      <OpenTemplateCard
        platform={templates}
        start={{ type: 'path', path: '/drop/ann.ruby-tools-1.0.0.msmtemplate' }}
        onClose={onClose}
        onKept={onKept}
      />,
    );
    expect((await screen.findByTestId('open-template-heading')).textContent).toBe(
      'Not checked by MCSuperMods',
    );
    expect(templates.openFile).toHaveBeenCalledWith({
      path: '/drop/ann.ruby-tools-1.0.0.msmtemplate',
    });
    expect(screen.getByTestId('open-template-card-adds').textContent).toContain('1 block');
    expect(screen.getByTestId('open-template-card-scripts').textContent).toContain('Has scripts');
    expect(screen.getByTestId('open-template-card-by').textContent).toBe('Made by Ann');
    const user = userEvent.setup();
    await user.click(screen.getByTestId('open-template-submit'));
    expect(templates.keep).toHaveBeenCalledWith({ handle: 'h1' });
    expect((await screen.findByTestId('open-template-kept')).textContent).toBe(USE_WORDS.kept);
    expect(onKept).toHaveBeenCalledOnce();
    await user.click(screen.getByTestId('open-template-submit'));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('asks main’s picker with no path, closes when cancelled and says a refusal', async () => {
    const templates = platform();
    templates.openFile.mockResolvedValueOnce({
      ok: false,
      code: 'cancelled',
      message: 'No file was chosen.',
    } as never);
    const onClose = vi.fn();
    render(<OpenTemplateCard platform={templates} start={{ type: 'pick' }} onClose={onClose} />);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(templates.openFile).toHaveBeenCalledWith({});
    cleanup();
    templates.openFile.mockResolvedValueOnce({
      ok: false,
      code: 'refused',
      message: 'This file is not a template.',
    } as never);
    render(<OpenTemplateCard platform={templates} start={{ type: 'pick' }} onClose={vi.fn()} />);
    expect((await screen.findByRole('alert')).textContent).toBe('This file is not a template.');
  });

  it('takes .msmtemplate before Bring in, which keeps .zip', () => {
    expect(isTemplateFile('ann.ruby-tools-1.0.0.msmtemplate')).toBe(true);
    expect(isTemplateFile('RUBY.MSMTEMPLATE')).toBe(true);
    expect(isTemplateFile('ann.ruby-tools-1.0.0.zip')).toBe(false);
    expect(isBringInFile('ann.ruby-tools-1.0.0.zip')).toBe(true);
    expect(isBringInFile('ann.ruby-tools-1.0.0.msmtemplate')).toBe(false);
  });
});

describe('Settings > Templates (B1460)', () => {
  it('lists My templates with Save as a file…, Share it… and Remove', async () => {
    const templates = platform();
    const fetched = vi.fn(async () => {
      throw new Error('No request may be made.');
    });
    vi.stubGlobal('fetch', fetched);
    render(<TemplatesPage platform={templates} />);
    const row = await screen.findByTestId('settings-template-0');
    expect(row.textContent).toContain('Ruby tools');
    expect(row.textContent).toContain('Version 1.0.0 · Made here');
    const user = userEvent.setup();
    await user.click(screen.getByTestId('settings-template-share-0'));
    expect(templates.share).toHaveBeenCalledWith({ id: 'ann.ruby-tools', version: '1.0.0' });
    expect((await screen.findByTestId('settings-template-said-0')).textContent).toBe(
      'Saved as /out/ann.ruby-tools-1.0.0.zip. The form Share a template is open in your browser. Drag the file MCSuperMods just saved into the form and press Submit.',
    );
    // The window sends nothing anywhere: main writes the file and opens the address.
    expect(fetched).not.toHaveBeenCalled();
    await user.click(screen.getByTestId('settings-template-save-0'));
    await waitFor(() =>
      expect(screen.getByTestId('settings-template-said-0').textContent).toBe(
        'Saved as /out/ann.ruby-tools-1.0.0.msmtemplate.',
      ),
    );
    templates.list.mockResolvedValue([]);
    await user.click(screen.getByTestId('settings-template-remove-0'));
    expect(templates.remove).toHaveBeenCalledWith({ id: 'ann.ruby-tools', version: '1.0.0' });
    expect(await screen.findByTestId('settings-templates-none')).toBeTruthy();
  });

  it('opens a template from the page and lists it once kept', async () => {
    const templates = platform([]);
    render(<TemplatesPage platform={templates} />);
    expect(await screen.findByTestId('settings-templates-none')).toBeTruthy();
    const user = userEvent.setup();
    await user.click(screen.getByTestId('settings-templates-open'));
    expect(templates.openFile).toHaveBeenCalledWith({});
    expect((await screen.findByTestId('open-template-heading')).textContent).toBe(
      USE_WORDS.notChecked,
    );
    templates.list.mockResolvedValue([{ ...ITEM, source: 'file' }]);
    await user.click(screen.getByTestId('open-template-submit'));
    expect((await screen.findByTestId('settings-template-0')).textContent).toContain(
      'Opened from a file',
    );
    await user.click(screen.getByTestId('open-template-submit'));
    expect(screen.queryByTestId('open-template')).toBeNull();
  });
});
