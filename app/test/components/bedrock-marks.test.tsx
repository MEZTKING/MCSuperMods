// @vitest-environment happy-dom
/**
 * **Works on Bedrock** (ADR 0160 D2, D3; B1435): the marks' sort and fold, a `partial` kind's
 * template checked once, the Creator's split, New project's order, and a Java mod's Add dialog,
 * Creator and New project unchanged.
 */
import type { Json, Project } from '@msm/core';
import type {
  BedrockAddonFacts,
  BedrockLowering,
  ElementKind,
  ElementTemplate,
  ProjectStarter,
  TargetFacts,
} from '@msm/plugin-api';
import { blocksItemsKinds, blocksItemsTemplates } from '@msm/plugin-blocks-items';
import { libraryStarters } from '@msm/plugin-library';
import { worksOnBedrock } from '@msm/plugin-library/bedrock-marks';
import { resourcePackKinds, resourcePackTemplates } from '@msm/plugin-resourcepack';
import { builtInTargets } from '@msm/targets';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addMarks,
  bedrockFirst,
  clearTemplateMarks,
  FLOW_NOTHING_LIKE,
  FLOW_PART_LEFT_OUT,
  foldTemplates,
  JAVA_ONLY,
  loweringMark,
  NO_BEDROCK_SENTENCE,
  splitFlows,
  type TemplateMark,
  type TemplateMarkDeps,
  templateMark,
} from '../../src/renderer/src/components/bedrock-marks/marks';
import { CreatorDialog } from '../../src/renderer/src/components/creator/CreatorDialog';
import { creatorFlows } from '../../src/renderer/src/components/creator/creator-model';
import { NewElementDialog } from '../../src/renderer/src/components/NewElementDialog';
import { NewProjectDialog } from '../../src/renderer/src/components/NewProjectDialog';
import { useUiStore } from '../../src/renderer/src/store/ui-store';
import { templatesFor } from '../../src/renderer/src/studios/templates';
import { aiSession } from './ai-fixtures';
import { windowAddonFacts } from './bring-in/bedrock-fixture';
import { PRELOAD_TIMEOUT_MS } from './lazy-chunks';

const target = builtInTargets.find((entry) => entry.target.id === 'mc-26.4')
  ?.target as unknown as TargetFacts;

afterEach(() => {
  cleanup();
  clearTemplateMarks();
  useUiStore.setState({ snapshot: null });
});

beforeEach(() => {
  window.msmMoreOptionsOpen = false;
});

const template = (id: string, kind: string, category = 'Things'): ElementTemplate => ({
  id,
  kind,
  title: id,
  description: `A ${id}.`,
  category,
  data: () => ({}),
});

const lowering = (leftOut: BedrockLowering['leftOut']): BedrockLowering => ({
  files: [],
  entries: [],
  leftOut,
});

function fakeDeps(kinds: Record<string, Partial<ElementKind>>): TemplateMarkDeps {
  return {
    kindOf: (kind) => kinds[kind] as ElementKind | undefined,
    pluginKindWords: (kind) => (kind === 'their:kind' ? 'A plugin’s kind.' : undefined),
    element: async (entry) =>
      ({ formatVersion: 1, id: `demo:${entry.id}`, kind: entry.kind, data: {}, meta: {} }) as never,
    facts: async () => ({ identifiers: {} }) as unknown as BedrockAddonFacts,
    bedrockId: (id) => id.replace(':', '_'),
  };
}

describe('a template mark', () => {
  it('follows the kind for full and none, and the lowering for partial', async () => {
    const lowerBedrock = vi.fn(() =>
      lowering([
        {
          element: { id: 'x', kind: 'k:partial' },
          part: 'its glow',
          reason: 'no-component',
          words: 'Bedrock has no glow.',
          at: '/glow',
        },
      ]),
    );
    const deps = fakeDeps({
      'k:full': { id: 'k:full', bedrockSupport: 'full' },
      'k:none': { id: 'k:none', bedrockLeftOut: 'Bedrock has no adventures.' },
      'k:bare': { id: 'k:bare' },
      'k:partial': { id: 'k:partial', bedrockSupport: 'partial', lowerBedrock },
    });
    expect(await templateMark(template('a', 'k:full'), target, deps)).toEqual({ mark: 'goes' });
    expect(await templateMark(template('b', 'k:none'), target, deps)).toEqual({
      mark: 'java-only',
      words: 'Bedrock has no adventures.',
    });
    expect(await templateMark(template('c', 'k:bare'), target, deps)).toEqual({
      mark: 'java-only',
      words: NO_BEDROCK_SENTENCE,
    });
    expect((await templateMark(template('d', 'their:kind'), target, deps)).mark).toBe('java-only');
    expect(await templateMark(template('e', 'k:partial'), target, deps)).toEqual({
      mark: 'changes',
      words: 'Bedrock has no glow.',
    });
  });

  it('checks a template of a partial kind once a target', async () => {
    const lowerBedrock = vi.fn(() => lowering([]));
    const deps = fakeDeps({ 'k:partial': { id: 'k:partial', lowerBedrock } });
    const one = template('one', 'k:partial');
    const marks = await Promise.all([
      templateMark(one, target, deps),
      templateMark(one, target, deps),
    ]);
    await templateMark(one, target, deps);
    expect(marks).toEqual([{ mark: 'goes' }, { mark: 'goes' }]);
    expect(lowerBedrock).toHaveBeenCalledOnce();
    await templateMark(template('two', 'k:partial'), target, deps);
    expect(lowerBedrock).toHaveBeenCalledTimes(2);
  });

  it('reads a name change as nothing and the whole element left out as Java only', () => {
    const element = { id: 'x', kind: 'k' };
    expect(
      loweringMark(
        lowering([
          {
            element,
            part: 'its name on Bedrock',
            reason: 'identifier-changed',
            words: 'Renamed.',
            section: 'name',
          },
        ]),
      ),
    ).toEqual({ mark: 'goes' });
    expect(
      loweringMark(lowering([{ element, reason: 'needs-code', words: 'Bedrock needs code.' }])),
    ).toEqual({ mark: 'java-only', words: 'Bedrock needs code.' });
    // Minecraft's own model a template starts from: the user's own takes its place.
    expect(
      loweringMark(lowering([{ element, reason: 'not-checked', words: 'Minecraft’s own model.' }])),
    ).toEqual({ mark: 'changes', words: 'Minecraft’s own model.' });
  });
});

describe('the Add dialog marks', () => {
  it('fold Java-only templates under Java only at the bottom, each group in its order', async () => {
    const templates = [
      template('a', 'k:none', 'Blocks'),
      template('b', 'k:full', 'Blocks'),
      template('c', 'k:none', 'Items'),
      template('d', 'k:full', 'Items'),
    ];
    const marks = await addMarks(
      templates,
      target,
      fakeDeps({ 'k:full': { id: 'k:full', bedrockSupport: 'full' }, 'k:none': { id: 'k:none' } }),
    );
    expect(foldTemplates(templates, marks.marks as Map<string, TemplateMark>)).toEqual({
      shown: [templates[1], templates[3]],
      javaOnly: [templates[0], templates[2]],
    });
    expect(
      marks.groups(templates).map(([category, entries]) => [category, entries.length]),
    ).toEqual([
      ['Blocks', 1],
      ['Items', 1],
      [JAVA_ONLY, 2],
    ]);
  });

  it('marks the built-in templates by their own Bedrock lowering in a Bedrock mod', async () => {
    const facts = await windowAddonFacts();
    const kinds = [...blocksItemsKinds, ...resourcePackKinds] as unknown as ElementKind[];
    const { setCreditSession } = await import('../../src/renderer/src/bring-in/credit');
    setCreditSession({
      registry: { get: (id: string) => kinds.find((kind) => kind.id === id) },
      kindPlugins: new Map(),
      externalPlugins: [],
      kindDefault: (id: string) => kinds.find((kind) => kind.id === id)?.defaultData as Json,
    } as never);
    (window as unknown as { msm: unknown }).msm = {
      bedrockExport: { facts: async () => ({ ok: true, facts }) },
    };
    useUiStore.setState({
      snapshot: {
        project: { settings: { 'msm.edition': 'bedrock' }, namespaces: [] },
      } as never,
    });
    const templates = templatesFor(
      kinds.map((kind) => kind.id),
      [...blocksItemsTemplates, ...resourcePackTemplates],
    );
    render(
      <NewElementDialog
        namespaces={['demo']}
        templates={templates}
        kindDefault={() => undefined}
        target={target}
        onCancel={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );
    const javaOnly = await screen.findByTestId('template-group-java-only', undefined, {
      timeout: 20_000,
    });
    const groups = screen
      .getAllByTestId(/^template-group-/)
      .map((group) => group.getAttribute('data-testid'));
    expect(groups.at(-1)).toBe('template-group-java-only');
    // A geo model goes whole (`full`); a block marks how Bedrock takes it, by its own lowering.
    const marks = screen.getAllByTestId(/^template-mark-/);
    expect(marks).toHaveLength(templates.length);
    expect(marks.map((mark) => mark.textContent)).toContain('Goes to Bedrock');
    // A plain block starts from Minecraft's stone: it goes with changes, not Java only.
    expect(screen.getByTestId('template-mark-msm_block_simple').textContent).toBe(
      'Goes with changes',
    );
    expect(within(javaOnly).getAllByText(/^Java only: /).length).toBeGreaterThan(0);
    setCreditSession(null);
    (window as unknown as { msm?: unknown }).msm = undefined;
  }, 30_000);

  it('leave a Java mod’s Add dialog as it was', async () => {
    useUiStore.setState({
      snapshot: { project: { settings: {}, namespaces: [] } } as never,
    });
    render(
      <NewElementDialog
        namespaces={['demo']}
        templates={templatesFor(
          resourcePackKinds.map((kind) => kind.id),
          resourcePackTemplates,
        )}
        kindDefault={() => undefined}
        target={target}
        onCancel={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );
    await new Promise((done) => setTimeout(done, 50));
    expect(screen.queryAllByTestId(/^template-mark-/)).toEqual([]);
    expect(screen.queryByTestId('template-group-java-only')).toBeNull();
  });
});

describe('the Creator in a mod made for Bedrock', () => {
  // The Creator starts loading its preview chunk when it opens: loaded here first, so none of it
  // is still loading when the file's environment is torn down.
  beforeAll(
    () => import('../../src/renderer/src/components/creator/CreatorPreview'),
    PRELOAD_TIMEOUT_MS,
  );
  const flows = creatorFlows(libraryStarters, target);

  it('puts the 11 flows that leave nothing out first and 61 under Java only (B1435)', () => {
    expect(flows).toHaveLength(72);
    const split = splitFlows(flows, target.id, () => undefined);
    expect(split.goes.map((flow) => flow.starter.id).sort()).toEqual(
      [
        'boss',
        'consumable',
        'farm-animal',
        'flying-mob',
        'food',
        'mount',
        'pet',
        'simple-block',
        'totem',
        'water-mob',
        'weapon',
      ].filter((id) => worksOnBedrock(`starter:${id}`, target.id)),
    );
    expect(split.goes).toHaveLength(11);
    expect(split.javaOnly).toHaveLength(61);
  });

  it('gives the reason by the flow’s kinds', () => {
    const starter = (id: string, requiresKinds: string[]): { starter: ProjectStarter } => ({
      starter: { id, requiresKinds } as unknown as ProjectStarter,
    });
    const kinds: Record<string, Partial<ElementKind>> = {
      'msm:block': { bedrockSupport: 'partial' },
      'msm:game': { bedrockSupport: 'none' },
    };
    const split = splitFlows(
      [starter('game', ['msm:game']), starter('blocks', ['msm:block', 'msm:game'])],
      target.id,
      (kind) => kinds[kind],
    );
    expect(split.javaOnly.map((entry) => entry.reason)).toEqual([
      FLOW_NOTHING_LIKE,
      FLOW_PART_LEFT_OUT,
    ]);
  });

  async function renderCreator(settings: Record<string, Json>) {
    const { session } = await aiSession();
    const project = session.snapshot.project as Project;
    render(
      <CreatorDialog
        session={session}
        project={{ ...project, settings }}
        namespaces={['demo']}
        edit={null}
        start={null}
        folders={session.target.folders.resource}
        readProjectAsset={async () => null}
        vanilla={null}
        onClose={vi.fn()}
        onCreated={vi.fn()}
        webgl={false}
      />,
    );
  }

  it('folds the rest under Java only, still made from there', async () => {
    await renderCreator({ 'msm.edition': 'bedrock' });
    const javaOnly = await screen.findByTestId('creator-java-only', undefined, { timeout: 10_000 });
    expect(within(javaOnly).getByTestId('creator-flow-gear-set')).toBeTruthy();
    expect(
      within(screen.getByTestId('creator-group-gear')).getByTestId('creator-flow-weapon'),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId('creator-group-gear')).queryByTestId('creator-flow-gear-set'),
    ).toBeNull();
  });

  it('leaves a Java mod’s Creator as it was', async () => {
    await renderCreator({});
    await new Promise((done) => setTimeout(done, 50));
    expect(screen.queryByTestId('creator-java-only')).toBeNull();
    expect(
      within(screen.getByTestId('creator-group-gear')).getByTestId('creator-flow-gear-set'),
    ).toBeTruthy();
  });
});

describe('New project for Bedrock', () => {
  it('lists the 17 starters that work on Bedrock first', () => {
    const options = libraryStarters.map((starter) => ({ id: starter.id }));
    const { works, rest } = bedrockFirst(options, target.id);
    expect(works).toHaveLength(17);
    expect(works.map((option) => option.id)).toContain('custom-sword');
    expect(works.length + rest.length).toBe(options.length);
    expect(bedrockFirst(options, 'mc-0.0').works).toEqual([]);
  });

  it('shows them as the first group, and a Java mod’s list as it was', async () => {
    const starters = libraryStarters.filter((starter) =>
      ['custom-sword', 'custom_ore', 'simple-block'].includes(starter.id),
    );
    const view = render(
      <NewProjectDialog
        starters={starters}
        targets={[target]}
        defaultTargetId={target.id}
        edition="bedrock"
        onCancel={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );
    const first = await screen.findByTestId('starter-group-bedrock', undefined, {
      timeout: 10_000,
    });
    expect(within(first).getByTestId('starter-card-custom-sword')).toBeTruthy();
    expect(within(first).queryByTestId('starter-card-custom_ore')).toBeNull();
    expect(screen.getAllByRole('group').map((group) => group.getAttribute('data-testid'))[0]).toBe(
      'starter-group-bedrock',
    );
    view.unmount();

    render(
      <NewProjectDialog
        starters={starters}
        targets={[target]}
        defaultTargetId={target.id}
        onCancel={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );
    await new Promise((done) => setTimeout(done, 50));
    expect(screen.queryByTestId('starter-group-bedrock')).toBeNull();
  });
});
