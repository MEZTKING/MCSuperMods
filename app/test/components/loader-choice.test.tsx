// @vitest-environment happy-dom
/**
 * **Which mod loader is it for?** (ADR 0159 D6, B1407): the words read from the target's
 * `neoforge` fact, the radios greyed where a version lacks NeoForge, New project's and New's
 * requests, Pack settings' write as one undo step, and a new or opened mod left on Fabric
 * unchanged on disk.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createMemoryFileSystem, type Json, LOADERS_SETTING } from '@msm/core';
import { readProjectLoaders } from '@msm/core/loaders';
import type { ProjectStarter, TargetFacts } from '@msm/plugin-api';
import { builtInTargets, defaultTargetId, targetFacts } from '@msm/targets';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NewModDialog } from '../../src/renderer/src/components/NewModDialog';
import {
  NewProjectDialog,
  type NewProjectRequest,
} from '../../src/renderer/src/components/NewProjectDialog';
import { LoaderChoiceField } from '../../src/renderer/src/components/wizard/LoaderChoice';
import {
  choiceOfLoaders,
  LOADER_CHOICES,
  loaderChoiceOffered,
  loadersOfChoice,
  NEOFORGE_TEST_BUILD_LINE,
  neoforgeLine,
  newModLoaders,
  noNeoForgeLine,
  offeredChoice,
} from '../../src/renderer/src/components/wizard/loader-choice';
import { notYetLines } from '../../src/renderer/src/components/wizard/wizard-model';
import { CHOOSE_LOADER_LABEL, chooseLoader } from '../../src/renderer/src/studios/PackSettings';
import { targetsWith, targetsWithout } from '../helpers/target-with';
import { newSession } from '../session-fixture';
import { fakeStarter } from './library-fixtures';

afterEach(cleanup);

const builtIn: TargetFacts[] = builtInTargets.map(
  (bundle) => targetFacts(bundle.target.id) as TargetFacts,
);
const base = builtIn[0] as TargetFacts;
/** Made-up versions (90 and above), with and without NeoForge. */
const stable: TargetFacts = { ...base, id: 'mc-99.0', mcVersion: '99.0', neoforge: 'stable' };
const beta: TargetFacts = { ...base, id: 'mc-98.0', mcVersion: '98.0', neoforge: 'beta' };
const none: TargetFacts = { ...base, id: 'mc-97.0', mcVersion: '97.0' };
delete (none as { neoforge?: unknown }).neoforge;

describe('the loader words (ADR 0159 D6)', () => {
  it('offers Fabric, NeoForge and Both with their lines', () => {
    expect(LOADER_CHOICES.map((entry) => entry.line)).toEqual([
      'Fabric: lighter, most mods for new versions',
      'NeoForge: the big modpacks',
      'Both: one jar for Fabric and one for NeoForge',
    ]);
  });

  it('says nothing for a stable build, the test build for a beta one, and no build without', () => {
    expect(neoforgeLine(stable)).toBeNull();
    expect(neoforgeLine(beta)).toBe(NEOFORGE_TEST_BUILD_LINE);
    expect(NEOFORGE_TEST_BUILD_LINE).toContain("NeoForge's test build");
    expect(neoforgeLine(none)).toBe('NeoForge has no build for Minecraft 97.0 yet');
  });

  it('leaves the not-yet lines as they were: NeoForge has a line of its own', () => {
    expect(notYetLines(beta)).toEqual(notYetLines(stable));
    expect(notYetLines(none)).toEqual(notYetLines(stable));
  });

  it('reads the built-in targets by their facts', () => {
    for (const bundle of targetsWith((target) => target.neoforge)) {
      const facts = targetFacts(bundle.target.id) as TargetFacts;
      expect(loaderChoiceOffered('neoforge', facts), bundle.target.id).toBe(true);
      expect(neoforgeLine(facts)).toBe(facts.neoforge === 'beta' ? NEOFORGE_TEST_BUILD_LINE : null);
    }
    for (const bundle of targetsWithout((target) => target.neoforge)) {
      const facts = targetFacts(bundle.target.id) as TargetFacts;
      expect(loaderChoiceOffered('both', facts), bundle.target.id).toBe(false);
      expect(neoforgeLine(facts)).toBe(noNeoForgeLine(facts.mcVersion));
    }
  });

  it('turns choices into loaders and back, Fabric where NeoForge is missing', () => {
    expect(loadersOfChoice('both')).toEqual(['fabric', 'neoforge']);
    expect(choiceOfLoaders(['neoforge', 'fabric'])).toBe('both');
    expect(choiceOfLoaders(['neoforge'])).toBe('neoforge');
    expect(choiceOfLoaders(['fabric'])).toBe('fabric');
    expect(offeredChoice('neoforge', none)).toBe('fabric');
    expect(newModLoaders('fabric', stable)).toBeUndefined();
    expect(newModLoaders('neoforge', stable)).toEqual(['neoforge']);
    expect(newModLoaders('both', none)).toBeUndefined();
  });
});

describe('LoaderChoiceField', () => {
  it('greys NeoForge and Both with the reason on a version without NeoForge', () => {
    render(<LoaderChoiceField facts={none} value="neoforge" onChange={() => undefined} />);
    expect((screen.getByTestId('loader-choice-fabric') as HTMLInputElement).checked).toBe(true);
    expect((screen.getByTestId('loader-choice-neoforge') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByTestId('loader-choice-both') as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByTestId('loader-choice-reason').textContent).toBe(
      'NeoForge has no build for Minecraft 97.0 yet',
    );
  });

  it('offers every choice on a beta pin and says it is the test build', async () => {
    const onChange = vi.fn();
    render(<LoaderChoiceField facts={beta} value="fabric" onChange={onChange} />);
    expect(screen.queryByTestId('loader-choice-reason')).toBeNull();
    expect(screen.getByTestId('loader-choice').textContent).toContain(NEOFORGE_TEST_BUILD_LINE);
    await userEvent.setup().click(screen.getByTestId('loader-choice-both'));
    expect(onChange).toHaveBeenCalledWith('both');
  });
});

function renderNewProject(targets: readonly TargetFacts[], defaultId: string) {
  const onCreate = vi.fn<(request: NewProjectRequest) => void>();
  render(
    <NewProjectDialog
      starters={[fakeStarter as ProjectStarter]}
      targets={targets}
      defaultTargetId={defaultId}
      onCreate={onCreate}
      onCancel={() => undefined}
    />,
  );
  return { onCreate, user: userEvent.setup() };
}

describe('New project', () => {
  it('asks the question beside the version and leaves Fabric out of the request', async () => {
    const { onCreate, user } = renderNewProject([stable, none], stable.id);
    expect(screen.getByTestId('loader-choice').textContent).toContain(
      'Which mod loader is it for?',
    );
    expect(screen.queryByTestId('new-project-target-neoforge')).toBeNull();
    await user.click(screen.getByTestId('new-project-dialog-submit'));
    expect(onCreate.mock.calls[0]?.[0].loaders).toBeUndefined();
  });

  it('sends the chosen loaders, and the version picker says the test build', async () => {
    const { onCreate, user } = renderNewProject([beta], beta.id);
    expect(screen.getByTestId('new-project-target-neoforge').textContent).toBe(
      NEOFORGE_TEST_BUILD_LINE,
    );
    await user.click(screen.getByTestId('loader-choice-both'));
    await user.click(screen.getByTestId('new-project-dialog-submit'));
    expect(onCreate.mock.calls[0]?.[0].loaders).toEqual(['fabric', 'neoforge']);
  });

  it('greys NeoForge on a version without it and names the version in the picker', () => {
    renderNewProject([none], none.id);
    expect((screen.getByTestId('loader-choice-neoforge') as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByTestId('new-project-target-neoforge').textContent).toBe(
      'NeoForge has no build for Minecraft 97.0 yet',
    );
  });
});

describe("New's More options", () => {
  it('asks the question in More options, loaded lazily, and passes NeoForge to onCreate', async () => {
    const onCreate = vi.fn(async () => null);
    render(
      <NewModDialog
        parent="/mods"
        loaderFacts={stable}
        onCancel={() => undefined}
        onCreate={onCreate}
      />,
    );
    const user = userEvent.setup();
    // The unit tests' setup opens every More options, as the e2e runs do.
    await user.click(await screen.findByTestId('loader-choice-neoforge', {}, { timeout: 10_000 }));
    await user.type(screen.getByTestId('new-mod-name'), 'Ruby mod');
    await user.click(screen.getByTestId('new-mod-dialog-submit'));
    expect(onCreate).toHaveBeenCalledWith('/mods/Ruby mod', 'Ruby mod', ['neoforge']);
  });

  it('passes no loaders for Fabric', async () => {
    const onCreate = vi.fn(async () => null);
    render(<NewModDialog parent="/mods" onCancel={() => undefined} onCreate={onCreate} />);
    const user = userEvent.setup();
    await user.type(screen.getByTestId('new-mod-name'), 'Ruby mod');
    await user.click(screen.getByTestId('new-mod-dialog-submit'));
    expect(onCreate).toHaveBeenCalledWith('/mods/Ruby mod', 'Ruby mod');
  });
});

describe("Pack settings' choice", () => {
  it('writes nothing for Fabric on a mod without the setting', async () => {
    const applyChangeset = vi.fn(async () => undefined);
    await chooseLoader({}, 'fabric', { applyChangeset } as never);
    expect(applyChangeset).not.toHaveBeenCalled();
  });

  it('writes the loaders as one undo step', async () => {
    const applyChangeset = vi.fn(async () => undefined);
    await chooseLoader({}, 'both', { applyChangeset } as never);
    expect(applyChangeset).toHaveBeenCalledWith([], CHOOSE_LOADER_LABEL, {
      settings: { [LOADERS_SETTING]: ['fabric', 'neoforge'] },
    });
    await chooseLoader({ [LOADERS_SETTING]: ['neoforge'] }, 'fabric', {
      applyChangeset,
    } as never);
    expect(applyChangeset).toHaveBeenLastCalledWith([], CHOOSE_LOADER_LABEL, {
      settings: { [LOADERS_SETTING]: ['fabric'] },
    });
  });

  it('writes nothing when the mod already has those loaders', async () => {
    const applyChangeset = vi.fn(async () => undefined);
    await chooseLoader({ [LOADERS_SETTING]: ['neoforge', 'fabric'] }, 'both', {
      applyChangeset,
    } as never);
    expect(applyChangeset).not.toHaveBeenCalled();
  });
});

/** Every `msm.project.json` under `dir`, at most `depth` folders down. */
function projectFiles(dir: string, depth: number): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isFile() && entry.name === 'msm.project.json') found.push(path);
    else if (entry.isDirectory() && depth > 0 && entry.name !== 'node_modules') {
      found.push(...projectFiles(path, depth - 1));
    }
  }
  return found;
}

describe('mods made before the choice', () => {
  it('every project fixture and example is Fabric with no setting and no problem', () => {
    const root = resolve(process.cwd(), '..');
    const files = [
      ...projectFiles(join(root, 'fixtures'), 2),
      ...projectFiles(join(root, 'examples'), 3),
    ];
    expect(files.length).toBeGreaterThan(20);
    for (const file of files) {
      const settings =
        (JSON.parse(readFileSync(file, 'utf8')) as { settings?: Record<string, Json> }).settings ??
        {};
      expect(settings[LOADERS_SETTING], file).toBeUndefined();
      expect(readProjectLoaders(settings), file).toEqual({ loaders: ['fabric'], problems: [] });
    }
  });

  it('a new mod left on Fabric has no setting; one made for NeoForge has it', async () => {
    const fabricFs = createMemoryFileSystem();
    await newSession(fabricFs).session.newProject({ targetId: defaultTargetId });
    const fabric = JSON.parse(
      new TextDecoder().decode(await fabricFs.readFile('msm.project.json')),
    ) as { settings: Record<string, Json> };
    expect(fabric.settings[LOADERS_SETTING]).toBeUndefined();

    const neoforgeFs = createMemoryFileSystem();
    await newSession(neoforgeFs).session.newProject({
      targetId: defaultTargetId,
      loaders: ['neoforge'],
    });
    const neoforge = JSON.parse(
      new TextDecoder().decode(await neoforgeFs.readFile('msm.project.json')),
    ) as { settings: Record<string, Json> };
    expect(neoforge.settings[LOADERS_SETTING]).toEqual(['neoforge']);
  });

  it('opening a mod without the setting does not write its project file', async () => {
    const fs = createMemoryFileSystem();
    const { session } = newSession(fs);
    await session.newProject({ targetId: defaultTargetId });
    const before = await fs.readFile('msm.project.json');
    const writes: string[] = [];
    const writeFile = fs.writeFile.bind(fs);
    fs.writeFile = async (path, data) => {
      writes.push(path);
      await writeFile(path, data);
    };
    const reopened = newSession(fs).session;
    expect((await reopened.openProject()).ok).toBe(true);
    expect(writes).not.toContain('msm.project.json');
    expect(await fs.readFile('msm.project.json')).toEqual(before);
  });
});
