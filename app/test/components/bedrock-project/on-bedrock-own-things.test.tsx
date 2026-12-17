// @vitest-environment happy-dom
/**
 * The live views of Bedrock's own things on the **On Bedrock** tab (ADR 0160 D8; B1438): Bedrock
 * extras show the thing they add to, asked of main, with the file merged; a Bedrock file of your
 * own shows its text, and a block file is drawn as a block. A fake platform and session only.
 */
import type { Element, Project } from '@msm/core';
import type { BedrockAddonFacts, BedrockLowering, ElementKind, TargetFacts } from '@msm/plugin-api';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearBedrockFacts } from '../../../src/renderer/src/components/bedrock-export/gather';
import OnBedrockTabs, {
  type OnBedrockSession,
} from '../../../src/renderer/src/components/bedrock-export/OnBedrockTab';
// Loaded at once, as the tab's chunk is by the time anyone presses it.
import '../../../src/renderer/src/components/bedrock-export/parts/OnBedrockView';
import type { ResourceFolders } from '../../../src/renderer/src/preview/model-chain';
import type {
  BedrockExportPlatform,
  BedrockExportPreviewAnswer,
  BedrockExportPreviewFile,
  BedrockExportPreviewRequest,
} from '../../../src/shared/bedrock-export';

afterEach(cleanup);
beforeEach(() => clearBedrockFacts());

const folders = {} as ResourceFolders;
const FACTS = {
  identifiers: {
    pattern: '^[a-z0-9_]+$',
    replaced: ['-', '.', '/'],
    replacement: '_',
    reserved: ['minecraft'],
    maxLength: null,
  },
} as unknown as BedrockAddonFacts;

const el = (kind: string, id: string, data: unknown = {}): Element =>
  ({ kind, id, data, formatVersion: 1, meta: {} }) as unknown as Element;

function mod(elements: Element[]): Project {
  return {
    formatVersion: 1,
    name: 'Ruby Mod',
    namespaces: [{ name: 'ruby_mod', elements, assets: [] }],
    targets: ['mc-26.4'],
    plugins: [],
    settings: { 'msm.edition': 'bedrock' },
  } as unknown as Project;
}

function session(): OnBedrockSession {
  const lowering: BedrockLowering = { files: [], entries: [], leftOut: [] };
  const kind = { lowerBedrock: () => lowering } as unknown as ElementKind;
  return {
    target: { id: 'mc-26.4' },
    availableTargets: [{ id: 'mc-26.4' } as TargetFacts],
    registry: { get: () => kind },
    kindPlugins: new Map<string, string>(),
    externalPlugins: [],
  } as unknown as OnBedrockSession;
}

function platform(files: (request: BedrockExportPreviewRequest) => BedrockExportPreviewFile[]) {
  const asked: BedrockExportPreviewRequest[] = [];
  const fake = {
    facts: vi.fn(async () => ({ ok: true as const, facts: FACTS })),
    previewElement: vi.fn(async (request: BedrockExportPreviewRequest) => {
      asked.push(request);
      return {
        ok: true,
        element: {
          id: request.element.id,
          kind: request.element.kind,
          name: 'Thing',
          bedrockId: request.element.id,
          part: 'other',
          status: 'goes',
        },
        files: files(request),
        leftOut: [],
      } as unknown as BedrockExportPreviewAnswer;
    }),
  } as unknown as BedrockExportPlatform;
  return { fake, asked };
}

function show(project: Project, element: Element, fake: BedrockExportPlatform) {
  const view = (next: Project, shown: Element) => (
    <OnBedrockTabs
      project={next}
      element={shown}
      terrainSession={session()}
      platform={fake}
      java={<p>The Java view</p>}
      readProjectAsset={async () => null}
      folders={folders}
      webgl={false}
    />
  );
  const result = render(view(project, element));
  fireEvent.click(screen.getByTestId('preview-tab-bedrock'));
  return { again: (next: Project, shown: Element) => result.rerender(view(next, shown)) };
}

const blockFile = (color: string): BedrockExportPreviewFile => ({
  pack: 'behaviour',
  path: 'blocks/ruby_lamp.json',
  text: JSON.stringify({
    format_version: '1.90.0',
    'minecraft:block': {
      description: { identifier: 'ruby_mod:ruby_lamp' },
      components: { 'minecraft:map_color': color },
    },
  }),
});

describe('Bedrock extras on the tab', () => {
  it('shows the thing they add to with them merged, and follows an edit', async () => {
    const lamp = el('msm:block', 'ruby_mod:ruby_lamp');
    const extras = (color: string) =>
      el('msm:bedrock_extras', 'ruby_mod:ruby_lamp_bedrock', {
        file: 'block',
        for: 'ruby_mod:ruby_lamp',
        merge: { 'minecraft:block': { components: { 'minecraft:map_color': color } } },
      });
    let color = '#ff0000';
    const { fake, asked } = platform(() => [blockFile(color)]);
    const first = extras('#ff0000');
    const { again } = show(mod([lamp, first]), first, fake);
    expect((await screen.findByTestId('on-bedrock-merged-text')).textContent).toContain('#ff0000');
    expect(asked[0]?.element).toEqual({ id: lamp.id, kind: lamp.kind });
    color = '#00ff00';
    const second = extras('#00ff00');
    again(mod([lamp, second]), second);
    await screen.findByText(/#00ff00/);
  });

  it('says so when they add to nothing in the mod', async () => {
    const extras = el('msm:bedrock_extras', 'ruby_mod:lost', {
      file: 'block',
      for: 'ruby_mod:gone',
      merge: {},
    });
    const { fake } = platform(() => []);
    show(mod([extras]), extras, fake);
    expect(await screen.findByTestId('on-bedrock-extras-none')).toBeTruthy();
  });
});

describe('a Bedrock file of your own on the tab', () => {
  it('shows a file it cannot draw as its text', async () => {
    const trades = el('msm:bedrock_file', 'ruby_mod:trades', {
      pack: 'behaviour',
      path: 'trading/ruby_mod/trades.json',
      text: '{"tiers": []}',
    });
    const { fake } = platform(() => [
      { pack: 'behaviour', path: 'trading/ruby_mod/trades.json', text: '{"tiers": []}' },
    ]);
    show(mod([trades]), trades, fake);
    expect((await screen.findByTestId('on-bedrock-files')).textContent).toContain('"tiers"');
    expect(screen.queryByTestId('on-bedrock-block')).toBeNull();
  });

  it('draws a block file as a block and shows its text', async () => {
    const own = el('msm:bedrock_file', 'ruby_mod:own_lamp', {
      pack: 'behaviour',
      path: 'blocks/ruby_lamp.json',
      text: '',
    });
    const { fake } = platform(() => [blockFile('#ff0000')]);
    show(mod([own]), own, fake);
    expect(await screen.findByTestId('on-bedrock-block')).toBeTruthy();
    expect(screen.getByTestId('on-bedrock-files').textContent).toContain('map_color');
  });
});
