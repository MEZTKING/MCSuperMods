// @vitest-environment happy-dom
/**
 * **Publish to Modrinth…** (ADR 0152 D1 to D10; B1265) over a stubbed `window.msm.publish` and a
 * made-up mod: each step; nothing sent to Modrinth before a press; the version written before
 * the build; **Publish** off until the dry run is of the form and mod as they are now, stale
 * after an edit; the send with the plan's file digests, its progress, **Stop**, the done step's
 * links and the record written as its own step; the token only by its tail; every refusal in
 * main's words. No request leaves the test: the platform is a fake.
 */
import type { JsonObject, Project } from '@msm/core';
import type { PublishRoute } from '@msm/interop';
import type { OutputLayer } from '@msm/plugin-api';
import { encodePng } from '@msm/plugin-library';
import { targetById } from '@msm/targets';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { withAiNote } from '../../../src/renderer/src/components/ai-pictures/ai-note';
import { ExportFabricJarDialog } from '../../../src/renderer/src/components/ExportFabricJarDialog';
import { ModrinthTokenSection } from '../../../src/renderer/src/components/publish/ModrinthTokenSection';
import { PublishDialog } from '../../../src/renderer/src/components/publish/PublishDialog';
import {
  projectRefOf,
  slugOf,
  PUBLISH_WORDS as W,
} from '../../../src/renderer/src/components/publish/publish-words';
import type { PublishSource } from '../../../src/renderer/src/components/publish/use-publish';
import type { BuiltRoute } from '../../../src/renderer/src/publish/build-files';
import { PUBLISH_SETTING } from '../../../src/renderer/src/publish/record';
import {
  type PublishPlatform,
  type PublishProgress,
  type PublishSendAnswer,
  type PublishSendRequest,
  type PublishTokenStatus,
  publishFileDigests,
} from '../../../src/shared/publish';
import { targetWith } from '../../helpers/target-with';

/** The built-in target with Paper, picked by its facts. */
function withPaper() {
  const found = targetById(targetWith('paper'))?.target;
  if (found === undefined) throw new Error('No target with Paper.');
  return found;
}

/** A made-up built route: a few bytes and a clean report. */
function madeUpBuilt(route: PublishRoute, extra: Partial<BuiltRoute> = {}): BuiltRoute {
  return {
    route,
    report: { ok: true, problems: [], files: [] },
    data: new TextEncoder().encode(`made-up ${route}`),
    ...extra,
  };
}

/** A made-up token: never `mrp_…`, never real. */
const FAKE_TOKEN = 'made-up-token-for-tests-wxyz';

const MOD_JSON = {
  depends: { 'fabric-api': '*' },
  id: 'ruby_things',
  jars: [{ file: 'META-INF/jars/msm_runtime-0.1.0-test.jar' }],
};

function madeUpProject(settings: JsonObject = {}): Project {
  const element = (id: string, kind: string, data: JsonObject = {}) => ({
    id: `demo:${id}`,
    kind,
    data,
    formatVersion: 1,
    meta: { createdAt: '2026-12-11T00:00:00.000Z' },
  });
  return {
    formatVersion: 1,
    name: 'Ruby Things',
    plugins: [],
    settings,
    targets: [],
    namespaces: [
      {
        name: 'demo',
        assets: [],
        elements: [
          element('pack', 'minecraft:pack_mcmeta'),
          element('ruby_block', 'msm:block', { display_name: 'Ruby Block' }),
          element('greet', 'minecraft:function'),
        ],
      },
    ],
  } as unknown as Project;
}

const LAYERS: Record<string, OutputLayer[]> = {
  'minecraft:pack_mcmeta': ['datapack', 'resourcepack'],
  'msm:block': ['msm'],
  'minecraft:function': ['datapack'],
};

interface Calls {
  order: string[];
}

function fakeSource(project: Project, calls: Calls, extra: Partial<PublishSource> = {}) {
  let current = project;
  const source: PublishSource = {
    project,
    target: withPaper(),
    lower: (element) =>
      (LAYERS[element.kind] ?? []).map((layer) => ({ layer, path: `${layer}/${element.id}` })),
    current: () => current,
    buildPublishFiles: vi.fn(async (routes: readonly PublishRoute[]) => {
      calls.order.push(`build:${routes.join(',')}`);
      return routes.map((route) =>
        route === 'fabric-mod' ? madeUpBuilt(route, { modJson: MOD_JSON }) : madeUpBuilt(route),
      );
    }),
    setVersion: vi.fn(async (input) => {
      calls.order.push(`version:${input.version}:${input.licence ?? ''}`);
    }),
    writeRecord: vi.fn(async () => {
      calls.order.push('record');
    }),
    markPublished: vi.fn(async (version: string) => {
      calls.order.push(`published:${version}`);
    }),
    pictures: {
      project,
      readAsset: async () => new Uint8Array(),
      files: {
        exists: async () => false,
        readDir: async () => [],
        readFile: async () => new Uint8Array(),
      },
      screenshots: null,
    },
    codec: {
      decode: async () => ({ width: 1, height: 1, data: new Uint8ClampedArray(4) }),
      encode: () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
    },
    dialogs: {
      pickFiles: vi.fn(async () => []),
      saveFile: vi.fn(async () => '/made/up/list.txt'),
    },
    ...extra,
  };
  return { source, setCurrent: (next: Project) => (current = next) };
}

const STATUS: PublishTokenStatus = {
  set: true,
  tail: 'wxyz',
  encryptionAvailable: true,
  username: null,
};

function fakePlatform(change: Partial<PublishPlatform> = {}) {
  let listener: ((progress: PublishProgress) => void) | null = null;
  const platform: PublishPlatform = {
    tokenStatus: vi.fn(async () => STATUS),
    setToken: vi.fn(async () => ({ ok: true as const, status: STATUS })),
    clearToken: vi.fn(async () => ({
      ok: true as const,
      status: { ...STATUS, set: false, tail: null },
    })),
    checkToken: vi.fn(async () => ({
      ok: true as const,
      username: 'ruby_maker',
      status: { ...STATUS, username: 'ruby_maker' },
    })),
    findProject: vi.fn(async () => ({
      ok: true as const,
      project: {
        projectId: 'PROJ0001',
        slug: 'ruby-things',
        title: 'Ruby Things',
        status: 'draft',
        members: [],
        versions: [{ versionId: 'VERS0000', versionNumber: '1.0.0', status: 'listed' }],
        member: true,
      },
    })),
    slugFree: vi.fn(async () => ({ ok: true as const, free: true })),
    gameVersions: vi.fn(async () => ({
      ok: true as const,
      versions: [{ version: withPaper().mcVersion, type: 'release', major: true }],
    })),
    loaders: vi.fn(async () => ({ ok: true as const, loaders: [] })),
    categories: vi.fn(async () => ({
      ok: true as const,
      categories: [
        { name: 'decoration', projectType: 'mod', header: 'categories' },
        { name: 'magic', projectType: 'mod', header: 'categories' },
        { name: 'realistic', projectType: 'resourcepack', header: 'categories' },
      ],
    })),
    dryRun: vi.fn(async () => ({
      ok: true as const,
      hash: 'e'.repeat(64),
      lines: [
        '1. Make the project "Ruby Things" on Modrinth as a draft',
        '   Sent with: Your token (ending …wxyz)',
      ],
      requests: [{ kind: 'create-project' as const, route: null, bodyLength: 900 }],
      totalBytes: 900,
      keptUntil: Date.now() + 60_000,
    })),
    send: vi.fn(async (request: PublishSendRequest): Promise<PublishSendAnswer> => {
      listener?.({
        hash: request.hash,
        index: 0,
        total: 2,
        kind: 'create-version',
        route: 'fabric-mod',
        bodyLength: 2_200_000,
        state: 'sending',
      });
      return {
        ok: true as const,
        answer: {
          projectId: 'PROJ0001',
          slug: 'ruby-things',
          versions: [
            { index: 1, route: 'fabric-mod', versionId: 'VERS0001', versionNumber: '1.0.0' },
          ],
          gallery: [],
          sent: 2,
          stopped: false,
        },
      };
    }),
    cancel: vi.fn(async () => {}),
    screenshots: vi.fn(async () => ({ ok: true as const, available: false, screenshots: [] })),
    screenshot: vi.fn(async () => ({ ok: true as const, bytes: new Uint8Array() })),
    onProgress: vi.fn((next) => {
      listener = next;
      return () => {
        listener = null;
      };
    }),
    ...change,
  };
  return platform;
}

/** The calls that would reach Modrinth. */
const MODRINTH_CALLS = [
  'checkToken',
  'findProject',
  'slugFree',
  'gameVersions',
  'loaders',
  'categories',
  'send',
] as const;

function modrinthCalls(platform: PublishPlatform): string[] {
  return MODRINTH_CALLS.filter(
    (name) => (platform[name] as ReturnType<typeof vi.fn>).mock.calls.length > 0,
  );
}

function open(
  options: { project?: Project; platform?: PublishPlatform; source?: Partial<PublishSource> } = {},
) {
  const calls: Calls = { order: [] };
  const project = options.project ?? madeUpProject();
  const { source, setCurrent } = fakeSource(project, calls, options.source);
  const platform = options.platform ?? fakePlatform();
  const onClose = vi.fn();
  const view = render(<PublishDialog source={source} platform={platform} onClose={onClose} />);
  return { calls, source, platform, onClose, view, setCurrent };
}

const tab = (step: string) => fireEvent.click(screen.getByTestId(`publish-tab-${step}`));
const type = (testId: string, value: string) =>
  fireEvent.change(screen.getByTestId(testId), { target: { value } });

/** Fills a new project's page so nothing blocks. */
async function fillNewPage() {
  tab('page');
  type('publish-summary', 'Adds ruby blocks to build with.');
  fireEvent.change(screen.getByTestId('publish-licence-choice'), { target: { value: 'MIT' } });
  // The AI question is asked on every publish (B1267).
  tab('check');
  fireEvent.click(await screen.findByTestId('publish-ai-no'));
}

async function toSend() {
  tab('send');
  await screen.findByTestId('publish-dry-run');
}

beforeEach(() => {
  window.msmMoreOptionsOpen = true;
  try {
    globalThis.localStorage?.clear();
  } catch {
    // No storage.
  }
});
afterEach(cleanup);

describe('the Publish dialog (ADR 0152; B1265)', () => {
  it('opens on Where as a new project and sends nothing to Modrinth while it is filled', async () => {
    const { platform } = open();
    expect(screen.getByTestId('publish-step-where')).toBeTruthy();
    expect((screen.getByTestId('publish-where-new') as HTMLInputElement).checked).toBe(true);
    await screen.findByText(W.tokenSet('wxyz'));
    for (const step of ['what', 'page', 'pictures', 'version']) {
      tab(step);
      expect(screen.getByTestId(`publish-step-${step}`)).toBeTruthy();
    }
    await fillNewPage();
    tab('check');
    await screen.findByTestId('publish-checks-clear');
    expect(modrinthCalls(platform)).toEqual([]);
    expect(platform.dryRun).not.toHaveBeenCalled();
  });

  it('offers the routes by what the mod holds, each with what it holds and why one is not', () => {
    open();
    tab('what');
    const fabric = screen.getByTestId('publish-route-fabric-mod') as HTMLInputElement;
    const data = screen.getByTestId('publish-route-data-pack') as HTMLInputElement;
    const looks = screen.getByTestId('publish-route-resource-pack') as HTMLInputElement;
    expect(fabric.checked).toBe(true);
    // The block needs the Fabric mod: the data pack is offered, not ticked, and says why.
    expect(data.disabled).toBe(false);
    expect(data.checked).toBe(false);
    expect(looks.disabled).toBe(true);
    expect(screen.getByTestId('publish-route-note-resource-pack').textContent).toMatch(
      /^Not offered: /,
    );
    fireEvent.click(data);
    expect(data.checked).toBe(true);
  });

  it('finds the recorded project on the press, and says when the account is not on its team', async () => {
    const record = {
      modrinth: {
        projectId: 'PROJ0001',
        slug: 'ruby-things',
        title: 'Ruby Things',
        versions: [],
        things: [],
      },
    };
    const platform = fakePlatform({
      findProject: vi.fn(async () => ({
        ok: true as const,
        project: {
          projectId: 'PROJ0001',
          slug: 'ruby-things',
          title: 'Ruby Things',
          status: 'approved',
          members: [],
          versions: [],
          member: false,
        },
      })),
    });
    open({ project: madeUpProject({ [PUBLISH_SETTING]: record }), platform });
    expect((screen.getByTestId('publish-where-recorded') as HTMLInputElement).checked).toBe(true);
    expect(platform.findProject).not.toHaveBeenCalled();
    await waitFor(() =>
      expect((screen.getByTestId('publish-find-project') as HTMLButtonElement).disabled).toBe(
        false,
      ),
    );
    fireEvent.click(screen.getByTestId('publish-find-project'));
    await screen.findByText(W.notMember);
    expect(platform.findProject).toHaveBeenCalledWith({ idOrSlug: 'PROJ0001' });
    expect(platform.gameVersions).toHaveBeenCalled();
  });

  it('reads a pasted link for a project I already have, and refuses what is not one', async () => {
    const { platform } = open();
    await screen.findByText(W.tokenSet('wxyz'));
    fireEvent.click(screen.getByTestId('publish-where-existing'));
    type('publish-existing', 'https://example.com/ruby');
    fireEvent.click(screen.getByTestId('publish-find-project'));
    await screen.findByText(W.notALink);
    expect(platform.findProject).not.toHaveBeenCalled();
    type('publish-existing', 'https://modrinth.com/mod/ruby-things/versions');
    fireEvent.click(screen.getByTestId('publish-find-project'));
    await screen.findByText(`${W.found('Ruby Things')} ${W.foundVersions(1)}`);
    expect(platform.findProject).toHaveBeenCalledWith({ idOrSlug: 'ruby-things' });
  });

  it('says a refusal of Find my project in main’s words', async () => {
    const platform = fakePlatform({
      findProject: vi.fn(async () => ({
        ok: false as const,
        code: 'unauthorised' as const,
        message: 'Your token cannot read projects: tick Read projects on Modrinth.',
        retryAfterSeconds: null,
        missingScope: 'PROJECT_READ',
      })),
    });
    open({ platform });
    await screen.findByText(W.tokenSet('wxyz'));
    fireEvent.click(screen.getByTestId('publish-where-existing'));
    type('publish-existing', 'ruby-things');
    fireEvent.click(screen.getByTestId('publish-find-project'));
    expect((await screen.findByTestId('publish-find-state')).textContent).toBe(
      'Your token cannot read projects: tick Read projects on Modrinth.',
    );
  });

  it('checks the name, draws the description as Markdown and ticks suggested categories', async () => {
    const platform = fakePlatform({
      slugFree: vi.fn(async () => ({ ok: true as const, free: false })),
    });
    open({ platform });
    await screen.findByText(W.tokenSet('wxyz'));
    tab('page');
    expect((screen.getByTestId('publish-slug') as HTMLInputElement).value).toBe('ruby-things');
    fireEvent.click(screen.getByTestId('publish-check-name'));
    await screen.findByText(W.nameTaken);
    expect(platform.slugFree).toHaveBeenCalledWith({ slug: 'ruby-things' });
    // An edit of the address makes the answer old.
    type('publish-slug', 'ruby-things-2');
    expect(screen.queryByText(W.nameTaken)).toBeNull();
    type('publish-description', '# Rubies\n\nShiny **red** blocks.');
    const view = screen.getByTestId('publish-description-view');
    expect(view.querySelector('h4')?.textContent).toBe('Rubies');
    expect(view.querySelector('strong')?.textContent).toBe('red');
    fireEvent.click(screen.getByTestId('publish-choose-categories'));
    const decoration = (await screen.findByTestId(
      'publish-category-decoration',
    )) as HTMLInputElement;
    expect(decoration.checked).toBe(true);
    expect((screen.getByTestId('publish-category-magic') as HTMLInputElement).checked).toBe(false);
    expect(screen.queryByTestId('publish-category-realistic')).toBeNull();
  });

  it('bumps the version and shows it as Modrinth lists it', () => {
    open();
    tab('version');
    expect(screen.getByTestId('publish-last-number').textContent).toBe(W.firstPublish);
    fireEvent.click(screen.getByTestId('publish-bump-minor'));
    expect((screen.getByTestId('publish-number') as HTMLInputElement).value).toBe('1.1.0');
    expect(screen.getByTestId('publish-version-card').textContent).toContain('Ruby Things 1.1.0');
    expect(screen.getByTestId('publish-version-card').textContent).toContain('Fabric mod');
  });

  it('writes the version and licence into the mod before building, then lists what blocks', async () => {
    const { calls } = open();
    tab('check');
    await screen.findByTestId('publish-checks-block');
    // No licence and no summary yet: both block, each in one sentence.
    expect(screen.getByTestId('publish-check-licence').textContent).toMatch(/^Choose a licence/);
    expect(screen.getByTestId('publish-check-summary')).toBeTruthy();
    expect(calls.order).toEqual(['version:1.0.0:', 'build:fabric-mod']);
    await fillNewPage();
    tab('check');
    await screen.findByTestId('publish-checks-clear');
    expect(calls.order.slice(2)).toEqual(['version:1.0.0:MIT', 'build:fabric-mod']);
    expect(screen.getByTestId('publish-check-draft').getAttribute('data-level')).toBe('says');
  });

  it('keeps Publish off until the dry run is fresh, and an edit after it makes it old', async () => {
    let answer: (() => void) | null = null;
    const base = fakePlatform();
    const platform = fakePlatform({
      dryRun: vi.fn(async (request) => {
        if ((base.dryRun as ReturnType<typeof vi.fn>).mock.calls.length > 0) {
          await new Promise<void>((resolve) => {
            answer = resolve;
          });
        }
        return base.dryRun(request);
      }),
    });
    open({ platform });
    await fillNewPage();
    tab('send');
    // While the list is being made, Publish stays off.
    expect(screen.getByTestId('publish-making')).toBeTruthy();
    expect((screen.getByTestId('publish-publish') as HTMLButtonElement).disabled).toBe(true);
    await screen.findByTestId('publish-dry-run');
    expect(screen.getByTestId('publish-dry-run').textContent).toContain(
      'Your token (ending …wxyz)',
    );
    expect((screen.getByTestId('publish-publish') as HTMLButtonElement).disabled).toBe(false);
    // An edit: the list shown is old, so coming back makes a new one before Publish is on.
    tab('page');
    type('publish-summary', 'Adds ruby blocks and ruby tools.');
    tab('send');
    expect((screen.getByTestId('publish-publish') as HTMLButtonElement).disabled).toBe(true);
    await waitFor(() => expect(answer).not.toBeNull());
    expect((screen.getByTestId('publish-publish') as HTMLButtonElement).disabled).toBe(true);
    await act(async () => answer?.());
    await waitFor(() =>
      expect((screen.getByTestId('publish-publish') as HTMLButtonElement).disabled).toBe(false),
    );
    expect(platform.dryRun).toHaveBeenCalledTimes(2);
    const second = (platform.dryRun as ReturnType<typeof vi.fn>).mock.calls[1]?.[0];
    expect(second.plan.project.data.summary).toBe('Adds ruby blocks and ruby tools.');
    expect(platform.send).not.toHaveBeenCalled();
  });

  it('makes the dry run stale when the mod changes under it', async () => {
    const { view, source, platform } = open();
    await fillNewPage();
    await toSend();
    const changed = madeUpProject();
    view.rerender(
      <PublishDialog
        source={{ ...source, project: changed }}
        platform={platform}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByTestId('publish-stale')).toBeTruthy();
    expect((screen.getByTestId('publish-publish') as HTMLButtonElement).disabled).toBe(true);
  });

  it('does not let a blocked publish reach the dry run', async () => {
    const { platform } = open();
    tab('send');
    await screen.findByTestId('publish-blocked');
    expect(platform.dryRun).not.toHaveBeenCalled();
    expect((screen.getByTestId('publish-publish') as HTMLButtonElement).disabled).toBe(true);
  });

  it('says a refused dry run in main’s words', async () => {
    const platform = fakePlatform({
      dryRun: vi.fn(async () => ({
        ok: false as const,
        code: 'too-large' as const,
        message: 'This publish is larger than Modrinth takes in one go (500 MB).',
        retryAfterSeconds: null,
        missingScope: null,
      })),
    });
    open({ platform });
    await fillNewPage();
    tab('send');
    expect((await screen.findByTestId('publish-dry-run-failed')).textContent).toBe(
      'This publish is larger than Modrinth takes in one go (500 MB).',
    );
  });

  it('sends the dry run with its files’ digests, shows progress, then the links and the record', async () => {
    const { platform, calls, source } = open();
    await fillNewPage();
    await toSend();
    fireEvent.click(screen.getByTestId('publish-publish'));
    await screen.findByTestId('publish-step-done');
    const plan = (platform.dryRun as ReturnType<typeof vi.fn>).mock.calls[0]?.[0].plan;
    expect(platform.send).toHaveBeenCalledWith({
      hash: 'e'.repeat(64),
      files: await publishFileDigests(plan),
    });
    expect(plan.project.kind).toBe('new');
    expect(plan.project.data.licenceId).toBe('MIT');
    const open_ = screen.getByTestId('publish-open-on-modrinth') as HTMLAnchorElement;
    expect(open_.href).toBe('https://modrinth.com/project/ruby-things');
    expect(screen.getByTestId('publish-done-list').textContent).toContain(
      W.doneVersion('1.0.0', 'Fabric mod'),
    );
    expect(screen.getByTestId('publish-review').textContent).toBe(W.review);
    expect(calls.order.slice(-2)).toEqual(['record', 'published:1.0.0']);
    const written = (source.writeRecord as ReturnType<typeof vi.fn>).mock.calls[0]?.[0];
    expect(written.modrinth.projectId).toBe('PROJ0001');
    expect(written.modrinth.versions[0].number).toBe('1.0.0');
    expect(JSON.stringify(written)).not.toContain('wxyz');
  });

  it('shows the progress in words and stops between requests', async () => {
    let finish: (() => void) | null = null;
    let progress: ((value: PublishProgress) => void) | null = null;
    const platform = fakePlatform({
      onProgress: vi.fn((listener) => {
        progress = listener;
        return () => {};
      }),
      send: vi.fn(
        (request: PublishSendRequest) =>
          new Promise<PublishSendAnswer>((resolve) => {
            progress?.({
              hash: request.hash,
              index: 0,
              total: 3,
              kind: 'create-version',
              route: 'fabric-mod',
              bodyLength: 2_200_000,
              state: 'sending',
            });
            finish = () =>
              resolve({
                ok: true as const,
                answer: {
                  projectId: 'PROJ0001',
                  slug: 'ruby-things',
                  versions: [],
                  gallery: [],
                  sent: 1,
                  stopped: true,
                },
              });
          }),
      ),
    });
    open({ platform });
    await fillNewPage();
    await toSend();
    fireEvent.click(screen.getByTestId('publish-publish'));
    expect((await screen.findByTestId('publish-progress')).textContent).toBe(
      W.progress(0, 3, W.progressVersion('the Fabric mod', '1.0.0'), '2.1 MB'),
    );
    fireEvent.click(screen.getByTestId('publish-stop'));
    expect(platform.cancel).toHaveBeenCalled();
    await act(async () => finish?.());
    expect((await screen.findByTestId('publish-done-stopped')).textContent).toBe(W.doneStopped);
  });

  it('says Modrinth’s refusal of a send in main’s words, with what reached it', async () => {
    const platform = fakePlatform({
      send: vi.fn(async () => ({
        ok: false as const,
        code: 'slug-taken' as const,
        message: 'Another project on Modrinth already has the address ruby-things.',
        retryAfterSeconds: null,
        missingScope: null,
        sent: null,
      })),
    });
    const { source } = open({ platform });
    await fillNewPage();
    await toSend();
    fireEvent.click(screen.getByTestId('publish-publish'));
    expect((await screen.findByTestId('publish-done-failed')).textContent).toBe(
      `${W.doneFailed} Another project on Modrinth already has the address ruby-things.`,
    );
    expect(screen.getByTestId('publish-done-nothing').textContent).toBe(W.doneNothing);
    expect(source.writeRecord).not.toHaveBeenCalled();
  });

  it('keeps Publish off without a token and offers Settings > Modrinth', async () => {
    const platform = fakePlatform({
      tokenStatus: vi.fn(async () => ({ ...STATUS, set: false, tail: null })),
    });
    const onOpen = vi.fn();
    const calls: Calls = { order: [] };
    const { source } = fakeSource(madeUpProject(), calls);
    render(
      <PublishDialog
        source={source}
        platform={platform}
        onOpenTokenSettings={onOpen}
        onClose={vi.fn()}
      />,
    );
    fireEvent.click(await screen.findByTestId('publish-open-token-settings'));
    expect(onOpen).toHaveBeenCalled();
    await fillNewPage();
    await toSend();
    expect(screen.getByTestId('publish-send-no-token').textContent).toBe(W.noToken);
    expect((screen.getByTestId('publish-publish') as HTMLButtonElement).disabled).toBe(true);
  });

  it('saves the list of what will be sent', async () => {
    const { source } = open();
    await fillNewPage();
    await toSend();
    fireEvent.click(screen.getByTestId('publish-save-list'));
    await screen.findByText(W.savedList);
    const saveFile = source.dialogs?.saveFile as ReturnType<typeof vi.fn>;
    const saved = saveFile.mock.calls[0]?.[0];
    expect(new TextDecoder().decode(saved.data)).toContain('Your token (ending …wxyz)');
  });

  it('closes on Escape', () => {
    const { onClose } = open();
    fireEvent.keyDown(screen.getByTestId('publish-where-new'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });
});

describe('the Publish dialog’s licence and AI checks (B1267)', () => {
  const RECORD: JsonObject = {
    authors: ['Test Author'],
    broughtIn: '2026-12-11T12:00:00.000Z',
    fileName: 'made-up-pack.zip',
    kind: 'datapack',
    licence: { id: 'LicenseRef-All-Rights-Reserved' },
    name: 'Made-up Pack',
    sha512: 'ab'.repeat(64),
  };

  it('keeps Publish off for brought-in files until the permission box is ticked', async () => {
    const { platform } = open({ project: madeUpProject({ 'msm.source': RECORD }) });
    await fillNewPage();
    const id = `licence.${'ab'.repeat(8)}`;
    expect(screen.getByTestId(`publish-check-${id}`).textContent).toContain(
      'This mod holds files from Made-up Pack by Test Author (All rights reserved). Modrinth’s rules say you must have the right to share everything you upload.',
    );
    expect(screen.queryByTestId('publish-checks-clear')).toBeNull();
    tab('send');
    await screen.findByTestId('publish-blocked');
    expect(platform.dryRun).not.toHaveBeenCalled();
    tab('check');
    fireEvent.click(await screen.findByTestId(`publish-check-${id}-tick`));
    expect(screen.getByTestId('publish-checks-clear')).toBeTruthy();
    await toSend();
    expect((screen.getByTestId('publish-publish') as HTMLButtonElement).disabled).toBe(false);
  });

  it('asks the AI question with its hints, and says where to disclose after Yes', async () => {
    open();
    tab('page');
    type('publish-summary', 'Adds ruby blocks to build with.');
    fireEvent.change(screen.getByTestId('publish-licence-choice'), { target: { value: 'MIT' } });
    tab('check');
    await screen.findByTestId('publish-ai-question');
    expect(screen.getByTestId('publish-ai-hints').textContent).toBe(
      'MCSuperMods knows of no AI-made changes or pictures in this mod.',
    );
    expect(screen.queryByTestId('publish-checks-clear')).toBeNull();
    fireEvent.click(screen.getByTestId('publish-ai-yes'));
    expect(screen.getAllByTestId('publish-ai-yes-line')).toHaveLength(2);
    await toSend();
    fireEvent.click(screen.getByTestId('publish-publish'));
    await screen.findByTestId('publish-step-done');
    expect(screen.getByTestId('publish-ai-disclosure').textContent).toContain(
      '“Contains AI-generated content”',
    );
  });

  it('refuses a picture made with Make with AI for the gallery', async () => {
    const noted = withAiNote(encodePng(new Uint8Array(16).fill(200), 2, 2), {
      service: 'Made-up Images',
      date: '2026-12-11',
    });
    open({
      source: {
        pictures: {
          project: madeUpProject(),
          readAsset: async () => new Uint8Array(),
          files: {
            exists: async () => true,
            readDir: async () => [{ name: '2026-12-11-1.png', kind: 'file' as const }],
            readFile: async () => noted,
          },
          screenshots: null,
        },
      },
    });
    await fillNewPage();
    tab('pictures');
    fireEvent.click(await screen.findByTestId('publish-candidate-tryit:2026-12-11-1.png'));
    tab('check');
    fireEvent.click(screen.getByTestId('publish-check-again'));
    const line = await screen.findByTestId(
      'publish-check-picture.gallery.tryit:2026-12-11-1.png.ai',
    );
    expect(line.textContent).toContain(
      'was made with Make with AI, so it cannot go in the gallery.',
    );
    expect(line.getAttribute('data-level')).toBe('blocks');
  });
});

describe('the Publish dialog’s helpers', () => {
  it('reads a project from a link or an address', () => {
    expect(projectRefOf('ruby-things')).toBe('ruby-things');
    expect(projectRefOf('modrinth.com/mod/ruby-things')).toBe('ruby-things');
    expect(projectRefOf('https://modrinth.com/project/AbCd1234/versions')).toBe('AbCd1234');
    expect(projectRefOf('https://example.com/mod/ruby')).toBeNull();
    expect(projectRefOf('two words')).toBeNull();
  });

  it('makes an address from a title', () => {
    expect(slugOf('Ruby Things!')).toBe('ruby-things');
    expect(slugOf('Él')).toBe('el-mod');
    expect(slugOf('')).toBe('');
  });
});

describe('the Fabric jar dialog’s door', () => {
  it('opens Publish to Modrinth with the chosen options', () => {
    const onPublish = vi.fn();
    render(
      <ExportFabricJarDialog
        options={[]}
        onExport={vi.fn()}
        onClose={vi.fn()}
        onPublish={onPublish}
      />,
    );
    fireEvent.click(screen.getByTestId('fabric-jar-publish'));
    expect(onPublish).toHaveBeenCalledWith({});
  });
});

describe('Settings > Modrinth (ADR 0152 D2)', () => {
  it('saves and checks the token, showing only its last four characters', async () => {
    const platform = fakePlatform({
      tokenStatus: vi.fn(async () => ({ ...STATUS, set: false, tail: null })),
    });
    render(<ModrinthTokenSection publish={platform} />);
    await screen.findByText('No token saved');
    const field = screen.getByTestId('settings-modrinth-token') as HTMLInputElement;
    expect(field.type).toBe('password');
    fireEvent.change(field, { target: { value: FAKE_TOKEN } });
    fireEvent.click(screen.getByTestId('settings-modrinth-save'));
    await screen.findByText('The token works: it is ruby_maker’s.');
    expect(platform.setToken).toHaveBeenCalledWith({ token: FAKE_TOKEN });
    expect(field.value).toBe('');
    expect(screen.getByTestId('settings-modrinth-status').textContent).toBe(
      'Token saved (…wxyz), ruby_maker’s',
    );
    expect(document.body.innerHTML).not.toContain(FAKE_TOKEN);
    expect(screen.getByTestId('settings-modrinth-scopes').querySelectorAll('li')).toHaveLength(6);
  });

  it('says main’s refusals and forgets the token', async () => {
    const platform = fakePlatform({
      checkToken: vi.fn(async () => ({
        ok: false as const,
        code: 'unauthorised' as const,
        message: 'Modrinth did not accept your token. Make a new one and save it here.',
        retryAfterSeconds: null,
        missingScope: null,
      })),
      setToken: vi.fn(async () => ({
        ok: false as const,
        code: 'encryption-unavailable' as const,
        message: 'no',
        retryAfterSeconds: null,
        missingScope: null,
      })),
    });
    render(<ModrinthTokenSection publish={platform} />);
    await screen.findByText('Token saved (…wxyz)');
    fireEvent.click(screen.getByTestId('settings-modrinth-check'));
    expect((await screen.findByTestId('settings-modrinth-result')).textContent).toBe(
      'Modrinth did not accept your token. Make a new one and save it here.',
    );
    fireEvent.change(screen.getByTestId('settings-modrinth-token'), {
      target: { value: FAKE_TOKEN },
    });
    fireEvent.click(screen.getByTestId('settings-modrinth-save'));
    await waitFor(() =>
      expect(screen.getByTestId('settings-modrinth-result').textContent).toMatch(
        /cannot encrypt the token/,
      ),
    );
    fireEvent.click(screen.getByTestId('settings-modrinth-forget'));
    await screen.findByText('The token is forgotten.');
    expect(screen.getByTestId('settings-modrinth-status').textContent).toBe('No token saved');
  });
});
