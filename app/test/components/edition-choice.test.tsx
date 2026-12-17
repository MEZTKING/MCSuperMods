// @vitest-environment happy-dom
/**
 * **Which Minecraft is it for?** (ADR 0160 D1, D2; B1427): the words, the versions found by the
 * presence of Bedrock facts (never by id), New project's request and its version words, Pack
 * settings' list of what Bedrock leaves out before a change and its write as one undo step, the
 * New project for Bedrock… command, and a Java mod's screens and files as they were.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createMemoryFileSystem, EDITION_SETTING, type Json, type Project } from '@msm/core';
import { readProjectEdition } from '@msm/core/edition';
import type { ProjectStarter, TargetFacts } from '@msm/plugin-api';
import { builtInTargets, defaultTargetId, targetFacts } from '@msm/targets';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BUILT_IN_COMMAND_IDS,
  BUILT_IN_COMMANDS,
} from '../../src/renderer/src/commands/built-in-commands';
import type { LeftOutRow } from '../../src/renderer/src/components/bedrock-export/export-bedrock-model';
import {
  NewProjectDialog,
  type NewProjectRequest,
} from '../../src/renderer/src/components/NewProjectDialog';
import {
  chooseEdition,
  EditionChoiceField,
  PackEdition,
} from '../../src/renderer/src/components/wizard/EditionChoice';
import {
  type BedrockVersions,
  bedrockFactsByHook,
  CHOOSE_EDITION_LABEL,
  EDITION_CHOICES,
  EDITION_QUESTION,
  editionHasLoaders,
  editionOffered,
  editionTargetId,
  editionTargets,
  findBedrockVersions,
  type LoadBedrockFacts,
  makesBedrock,
  NO_BEDROCK_VERSION_LINE,
  offeredEdition,
  reservedNamespaceLine,
  reservedOf,
} from '../../src/renderer/src/components/wizard/edition-choice';
import {
  bedrockVersionName,
  madeForBedrockWords,
} from '../../src/renderer/src/session/version-words';
import { newSession } from '../session-fixture';
import { fakeStarter } from './library-fixtures';

afterEach(cleanup);

const builtIn: TargetFacts[] = builtInTargets.map(
  (bundle) => targetFacts(bundle.target.id) as TargetFacts,
);
const base = builtIn[0] as TargetFacts;
/** Made-up versions: one that can make Bedrock add-ons (its facts measured), one that cannot. */
const withBedrock: TargetFacts = { ...base, id: 'mc-99.0', mcVersion: '99.0', channel: 'release' };
const withoutBedrock: TargetFacts = {
  ...base,
  id: 'mc-98.0',
  mcVersion: '98.0',
  channel: 'release',
};
delete (withoutBedrock as { placeTemplate?: unknown }).placeTemplate;
if (withBedrock.placeTemplate === undefined) {
  (withBedrock as { placeTemplate?: unknown }).placeTemplate = {};
}

/** The paired Bedrock version, made up (the plan's invented test version). */
const versionOf = async (targetId: string) => (targetId === withBedrock.id ? '90.0' : null);

/** Made-up add-on facts' names: only what the refusals read. */
const identifiers = {
  pattern: '^[a-z0-9_]+$',
  replaced: ['-', '.', '/'],
  replacement: '_',
  reserved: ['minecon', 'minecraft'],
  maxLength: null,
};
/** The made-up versions' add-on facts: `mc-99.0` has them, `mc-98.0` has none. */
const factsOf: LoadBedrockFacts = async (targetId) =>
  targetId === withBedrock.id ? { identifiers } : null;
/** The versions that can make Bedrock add-ons among the made-up ones. */
const versions: BedrockVersions = new Map([[withBedrock.id, identifiers.reserved]]);

describe('the edition words (ADR 0160 D2)', () => {
  it('asks the question with Java, Bedrock and Both, one line each', () => {
    expect(EDITION_QUESTION).toBe('Which Minecraft is it for?');
    expect(EDITION_CHOICES.map((entry) => entry.line)).toEqual([
      'Java: Windows, Mac and Linux computers, with mods',
      'Bedrock: phones, tablets, consoles and Windows',
      'Both: a mod for Java and an add-on for Bedrock',
    ]);
  });

  it('says the Bedrock version first, the Java version after', () => {
    expect(bedrockVersionName([1, 90, 0, 0, 0])).toBe('90.0');
    expect(madeForBedrockWords('90.0', '99.0')).toBe(
      'For Bedrock 90.0, made with Minecraft Java 99.0',
    );
    expect(madeForBedrockWords(null, '99.0')).toBe('Made with Minecraft Java 99.0');
  });

  it('gives a Bedrock mod no loader question, a Both mod its Java side’s', () => {
    expect(editionHasLoaders('java')).toBe(true);
    expect(editionHasLoaders('both')).toBe(true);
    expect(editionHasLoaders('bedrock')).toBe(false);
  });
});

describe('the versions by their Bedrock add-on facts’ hook alone (D-b, ADR 0163 D7)', () => {
  it('offers only versions with Bedrock facts to a Bedrock or Both mod', () => {
    const offered = [withoutBedrock, withBedrock];
    expect(makesBedrock(withBedrock, versions)).toBe(true);
    expect(makesBedrock(withoutBedrock, versions)).toBe(false);
    expect(editionTargets('java', offered, versions).map((t) => t.id)).toEqual([
      'mc-98.0',
      'mc-99.0',
    ]);
    expect(editionTargets('bedrock', offered, versions).map((t) => t.id)).toEqual(['mc-99.0']);
    expect(editionTargetId('both', offered, withoutBedrock.id, versions)).toBe(withBedrock.id);
    expect(editionTargetId('java', offered, withoutBedrock.id, versions)).toBe(withoutBedrock.id);
  });

  it('falls back to Java when no version can make Bedrock add-ons', () => {
    const none: BedrockVersions = new Map();
    expect(editionOffered('bedrock', [withoutBedrock], none)).toBe(false);
    expect(editionOffered('java', [withoutBedrock], none)).toBe(true);
    expect(offeredEdition('both', [withoutBedrock], none)).toBe('java');
  });

  it('keeps Bedrock offered while the versions are not known, with none to make it on', () => {
    expect(editionOffered('bedrock', [withBedrock], null)).toBe(true);
    expect(editionTargets('bedrock', [withBedrock], null)).toEqual([]);
    expect(makesBedrock(withBedrock, null)).toBe(false);
  });

  it('reads the hook, not another fact: measured facts without the hook make no add-ons', async () => {
    const hook = vi.fn(async () => ({ identifiers }));
    // `mc-98.0` has no `placeTemplate` but the hook; `mc-99.0` the fact but no hook.
    const full = (id: string) => (id === withoutBedrock.id ? { loadBedrockAddonFacts: hook } : {});
    const found = await findBedrockVersions(
      [withoutBedrock.id, withBedrock.id],
      bedrockFactsByHook(full as never, () => undefined),
    );
    expect([...found.keys()]).toEqual([withoutBedrock.id]);
    expect(hook).toHaveBeenCalledTimes(1);
  });

  it('asks main in the window, whose answer comes from the same hook', async () => {
    const facts = vi.fn(async ({ targetId }: { targetId: string }) =>
      targetId === withBedrock.id
        ? { ok: true as const, facts: { identifiers } as never }
        : { ok: false as const, code: 'no-facts' as const, message: 'None.' },
    );
    const load = bedrockFactsByHook(
      () => undefined,
      () => ({ facts }) as never,
    );
    const found = await findBedrockVersions([withoutBedrock.id, withBedrock.id], load);
    expect([...found.entries()]).toEqual([[withBedrock.id, ['minecon', 'minecraft']]]);
    expect(facts).toHaveBeenCalledTimes(2);
  });

  it('counts a version whose facts fail to load as one that cannot make add-ons', async () => {
    const found = await findBedrockVersions(['mc-99.0'], async () => {
      throw new Error('broken');
    });
    expect(found.size).toBe(0);
  });

  it('names the namespaces Bedrock keeps for itself, in the plan’s words', () => {
    expect(reservedOf(versions, withBedrock.id, ['ruby', 'minecraft'])).toEqual(['minecraft']);
    expect(reservedOf(versions, withoutBedrock.id, ['minecraft'])).toEqual([]);
    expect(reservedOf(null, withBedrock.id, ['minecraft'])).toEqual([]);
    expect(reservedNamespaceLine('minecraft')).toBe(
      "“minecraft” is Minecraft's own; pick another short name.",
    );
  });
});

describe('EditionChoiceField', () => {
  it('greys Bedrock and Both with the reason when no version can make them', () => {
    render(<EditionChoiceField value="bedrock" bedrockOffered={false} onChange={() => {}} />);
    expect((screen.getByTestId('edition-choice-java') as HTMLInputElement).checked).toBe(true);
    expect((screen.getByTestId('edition-choice-bedrock') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByTestId('edition-choice-both') as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByTestId('edition-choice-reason').textContent).toBe(NO_BEDROCK_VERSION_LINE);
  });
});

/** Presses Create once it can be pressed (a Bedrock mod waits for its versions). */
async function submit(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  const button = screen.getByTestId('new-project-dialog-submit') as HTMLButtonElement;
  await waitFor(() => expect(button.disabled).toBe(false));
  await user.click(button);
}

function renderNewProject(targets: readonly TargetFacts[], defaultId: string, edition?: 'bedrock') {
  const onCreate = vi.fn<(request: NewProjectRequest) => void>();
  render(
    <NewProjectDialog
      starters={[fakeStarter as ProjectStarter]}
      targets={targets}
      defaultTargetId={defaultId}
      onCreate={onCreate}
      onCancel={() => undefined}
      bedrockVersionOf={versionOf}
      bedrockFacts={factsOf}
      {...(edition === undefined ? {} : { edition })}
    />,
  );
  return { onCreate, user: userEvent.setup() };
}

describe('New project', () => {
  it('asks the question with Java chosen, and Java leaves the request and screen as they were', async () => {
    const { onCreate, user } = renderNewProject([withoutBedrock, withBedrock], withoutBedrock.id);
    expect(screen.getByTestId('edition-choice').textContent).toContain(EDITION_QUESTION);
    expect((screen.getByTestId('edition-choice-java') as HTMLInputElement).checked).toBe(true);
    // Java's version picker and loader question, outside More options, as before.
    expect(screen.queryByTestId('edition-made-for')).toBeNull();
    expect(screen.queryByTestId('more-options-new-project-java-version')).toBeNull();
    const select = screen.getByTestId('new-project-target') as HTMLSelectElement;
    expect(Array.from(select.options).map((option) => option.value)).toEqual([
      'mc-98.0',
      'mc-99.0',
    ]);
    expect(screen.getByTestId('loader-choice')).toBeTruthy();
    await submit(user);
    const request = onCreate.mock.calls[0]?.[0];
    expect(request?.edition).toBeUndefined();
    expect(request?.targetId).toBe('mc-98.0');
    expect(request && 'edition' in request).toBe(false);
  });

  it('starts a Bedrock mod on a version with Bedrock facts and says Bedrock’s version first', async () => {
    const { onCreate, user } = renderNewProject([withoutBedrock, withBedrock], withoutBedrock.id);
    await user.click(screen.getByTestId('edition-choice-bedrock'));
    expect(await screen.findByText('For Bedrock 90.0, made with Minecraft Java 99.0')).toBeTruthy();
    // The Java version is under More options (open in tests), offering only Bedrock's versions.
    const select = screen.getByTestId('new-project-target') as HTMLSelectElement;
    expect(Array.from(select.options).map((option) => option.value)).toEqual(['mc-99.0']);
    expect(screen.getByTestId('more-options-new-project-java-version')).toBeTruthy();
    // A Bedrock mod has no loader question.
    expect(screen.queryByTestId('loader-choice')).toBeNull();
    await submit(user);
    expect(onCreate.mock.calls[0]?.[0]).toMatchObject({ edition: 'bedrock', targetId: 'mc-99.0' });
    expect(onCreate.mock.calls[0]?.[0].loaders).toBeUndefined();
  });

  it('keeps the loader question for Both and sends both choices', async () => {
    const { onCreate, user } = renderNewProject([withBedrock], withBedrock.id);
    await user.click(screen.getByTestId('edition-choice-both'));
    expect(screen.getByTestId('loader-choice')).toBeTruthy();
    await submit(user);
    expect(onCreate.mock.calls[0]?.[0]).toMatchObject({ edition: 'both', targetId: 'mc-99.0' });
  });

  it('opens with Bedrock chosen when asked (New project for Bedrock…)', async () => {
    const { onCreate, user } = renderNewProject([withBedrock], withBedrock.id, 'bedrock');
    expect((screen.getByTestId('edition-choice-bedrock') as HTMLInputElement).checked).toBe(true);
    await submit(user);
    expect(onCreate.mock.calls[0]?.[0].edition).toBe('bedrock');
  });

  it('greys Bedrock when no version offered can make Bedrock add-ons, and stays on Java', async () => {
    const { onCreate, user } = renderNewProject([withoutBedrock], withoutBedrock.id, 'bedrock');
    await waitFor(() =>
      expect((screen.getByTestId('edition-choice-bedrock') as HTMLInputElement).disabled).toBe(
        true,
      ),
    );
    expect(screen.getByTestId('edition-choice-reason').textContent).toBe(NO_BEDROCK_VERSION_LINE);
    await submit(user);
    expect(onCreate.mock.calls[0]?.[0].edition).toBeUndefined();
  });
});

describe('New project refuses a namespace Bedrock keeps for itself (ADR 0163 D7)', () => {
  it('hands the host the chosen version’s refusal for a Bedrock mod, none for Java', async () => {
    const { onCreate, user } = renderNewProject([withBedrock], withBedrock.id, 'bedrock');
    await submit(user);
    const refuse = onCreate.mock.calls[0]?.[0].refuseNamespace;
    expect(refuse?.('minecraft')).toBe("“minecraft” is Minecraft's own; pick another short name.");
    expect(refuse?.('minecon')).toBe("“minecon” is Minecraft's own; pick another short name.");
    expect(refuse?.('ruby')).toBeUndefined();
    cleanup();
    const java = renderNewProject([withBedrock], withBedrock.id);
    await java.user.click(screen.getByTestId('new-project-dialog-submit'));
    expect(java.onCreate.mock.calls[0]?.[0].refuseNamespace).toBeUndefined();
  });

  it('asks a Java mod’s versions nothing', async () => {
    const asked = vi.fn(factsOf);
    const onCreate = vi.fn();
    render(
      <NewProjectDialog
        starters={[fakeStarter as ProjectStarter]}
        targets={[withBedrock]}
        defaultTargetId={withBedrock.id}
        onCreate={onCreate}
        onCancel={() => undefined}
        bedrockFacts={asked}
      />,
    );
    await userEvent.setup().click(screen.getByTestId('new-project-dialog-submit'));
    expect(onCreate).toHaveBeenCalledTimes(1);
    expect(asked).not.toHaveBeenCalled();
  });

  it('makes nothing in a folder whose name Bedrock keeps for itself', async () => {
    const fs = createMemoryFileSystem();
    const outcome = await newSession(fs).session.newProject({
      targetId: defaultTargetId,
      edition: 'bedrock',
      folder: '/mods/Minecraft',
      refuseNamespace: (namespace) =>
        namespace === 'minecraft' ? reservedNamespaceLine(namespace) : undefined,
    });
    expect(outcome).toEqual({
      ok: false,
      reason: "“minecraft” is Minecraft's own; pick another short name.",
    });
    await expect(fs.readFile('msm.project.json')).rejects.toThrow();
  });
});

describe('the command New project for Bedrock…', () => {
  it('is a built-in command with Home’s words', () => {
    expect(BUILT_IN_COMMAND_IDS).toContain('newBedrockProject');
    expect(BUILT_IN_COMMANDS.newBedrockProject.title).toBe('New project for Bedrock…');
    expect(BUILT_IN_COMMANDS.newBedrockProject.words).toContain('bedrock project');
  });
});

/** A made-up mod with the given settings. */
function mod(settings: Record<string, Json>): Project {
  return {
    formatVersion: 1,
    name: 'Ruby',
    namespaces: [],
    plugins: [],
    settings,
    targets: [withBedrock.id],
  } as unknown as Project;
}

const rows: LeftOutRow[] = [
  {
    key: 'a',
    element: { id: 'ruby:glow', kind: 'msm:particle' },
    name: 'Glow',
    words: 'Bedrock has no such particle.',
  },
];

describe("Pack settings' question", () => {
  it('lists what Bedrock will leave out before a change to Bedrock, and applies on the user’s word', async () => {
    const choose = vi.fn(async () => undefined);
    const leftOutOf = vi.fn(async () => rows);
    render(
      <PackEdition
        project={mod({})}
        target={withBedrock}
        bedrockOffered
        choose={choose}
        leftOutOf={leftOutOf}
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByTestId('edition-choice-bedrock'));
    expect(await screen.findByTestId('pack-edition-left-out-row')).toBeTruthy();
    expect(screen.getByTestId('pack-edition-left-out').textContent).toContain(
      'Glow: Bedrock has no such particle.',
    );
    expect(choose).not.toHaveBeenCalled();
    await user.click(screen.getByTestId('pack-edition-confirm'));
    expect(choose).toHaveBeenCalledWith({}, 'bedrock');
    await waitFor(() => expect(screen.queryByTestId('pack-edition-left-out')).toBeNull());
  });

  it('changes nothing when the user keeps the mod for Java', async () => {
    const choose = vi.fn(async () => undefined);
    render(
      <PackEdition
        project={mod({})}
        target={withBedrock}
        bedrockOffered
        choose={choose}
        leftOutOf={async () => []}
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByTestId('edition-choice-both'));
    expect(await screen.findByText('Nothing is left out.')).toBeTruthy();
    await user.click(screen.getByTestId('pack-edition-cancel'));
    expect(choose).not.toHaveBeenCalled();
    expect((screen.getByTestId('edition-choice-java') as HTMLInputElement).checked).toBe(true);
  });

  it('applies a change to Java at once, with nothing to confirm', async () => {
    const choose = vi.fn(async () => undefined);
    const leftOutOf = vi.fn(async () => rows);
    render(
      <PackEdition
        project={mod({ [EDITION_SETTING]: 'bedrock' })}
        target={withBedrock}
        bedrockOffered
        choose={choose}
        leftOutOf={leftOutOf}
      />,
    );
    await userEvent.setup().click(screen.getByTestId('edition-choice-java'));
    expect(choose).toHaveBeenCalledWith({ [EDITION_SETTING]: 'bedrock' }, 'java');
    expect(leftOutOf).not.toHaveBeenCalled();
    expect(screen.queryByTestId('pack-edition-left-out')).toBeNull();
  });

  it('says why when what Bedrock leaves out cannot be worked out, and still lets the user choose', async () => {
    const choose = vi.fn(async () => undefined);
    render(
      <PackEdition
        project={mod({})}
        target={withBedrock}
        bedrockOffered
        choose={choose}
        leftOutOf={async () => {
          throw new Error('MCSuperMods cannot ask what Bedrock gets here.');
        }}
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByTestId('edition-choice-bedrock'));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'MCSuperMods cannot ask what Bedrock gets here.',
    );
    await user.click(screen.getByTestId('pack-edition-confirm'));
    expect(choose).toHaveBeenCalledWith({}, 'bedrock');
  });

  it('greys Bedrock on a version without Bedrock facts with the version’s reason', () => {
    render(
      <PackEdition
        project={mod({})}
        target={withoutBedrock}
        bedrockOffered={makesBedrock(withoutBedrock, versions)}
        reason="Minecraft 98.0 cannot make Bedrock add-ons yet"
      />,
    );
    expect((screen.getByTestId('edition-choice-bedrock') as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByTestId('edition-choice-reason').textContent).toBe(
      'Minecraft 98.0 cannot make Bedrock add-ons yet',
    );
  });

  it('names a namespace Bedrock keeps for itself before a change, and cannot make the change', async () => {
    const choose = vi.fn(async () => undefined);
    render(
      <PackEdition
        project={mod({})}
        target={withBedrock}
        namespace="minecraft"
        bedrockFacts={factsOf}
        choose={choose}
        leftOutOf={async () => []}
      />,
    );
    await userEvent.setup().click(screen.getByTestId('edition-choice-bedrock'));
    expect((await screen.findByTestId('pack-edition-reserved')).textContent).toBe(
      "“minecraft” is Minecraft's own; pick another short name.",
    );
    expect(screen.getByTestId('pack-edition-left-out').textContent).toContain(
      'Before your mod is made for Bedrock',
    );
    expect((screen.getByTestId('pack-edition-confirm') as HTMLButtonElement).disabled).toBe(true);
    expect(choose).not.toHaveBeenCalled();
  });

  it('finds the version by its hook once Bedrock is asked for, and greys it without facts', async () => {
    const asked = vi.fn(factsOf);
    render(
      <PackEdition
        project={mod({})}
        target={withoutBedrock}
        namespace="ruby"
        bedrockFacts={asked}
        reason="Minecraft 98.0 cannot make Bedrock add-ons yet"
        leftOutOf={async () => []}
      />,
    );
    // A Java mod asks nothing until Bedrock is chosen.
    expect(asked).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByTestId('edition-choice-bedrock'));
    await waitFor(() =>
      expect((screen.getByTestId('edition-choice-bedrock') as HTMLInputElement).disabled).toBe(
        true,
      ),
    );
    expect(asked).toHaveBeenCalledWith(withoutBedrock.id);
    expect(screen.queryByTestId('pack-edition-left-out')).toBeNull();
    expect(screen.getByTestId('edition-choice-reason').textContent).toBe(
      'Minecraft 98.0 cannot make Bedrock add-ons yet',
    );
  });

  it('lets a mod with its own namespace change once the version is found', async () => {
    const choose = vi.fn(async () => undefined);
    render(
      <PackEdition
        project={mod({})}
        target={withBedrock}
        namespace="ruby"
        bedrockFacts={factsOf}
        choose={choose}
        leftOutOf={async () => []}
      />,
    );
    await userEvent.setup().click(screen.getByTestId('edition-choice-both'));
    const confirm = (await screen.findByTestId('pack-edition-confirm')) as HTMLButtonElement;
    await waitFor(() => expect(confirm.disabled).toBe(false));
    expect(screen.queryByTestId('pack-edition-reserved')).toBeNull();
    await userEvent.setup().click(confirm);
    expect(choose).toHaveBeenCalledWith({}, 'both');
  });

  it('writes the edition as one undo step, and nothing for Java on a mod without the setting', async () => {
    const applyChangeset = vi.fn(async () => undefined);
    await chooseEdition({}, 'java', { applyChangeset } as never);
    expect(applyChangeset).not.toHaveBeenCalled();
    await chooseEdition({}, 'both', { applyChangeset } as never);
    expect(applyChangeset).toHaveBeenCalledWith([], CHOOSE_EDITION_LABEL, {
      settings: { [EDITION_SETTING]: 'both' },
    });
    await chooseEdition({ [EDITION_SETTING]: 'both' }, 'both', { applyChangeset } as never);
    expect(applyChangeset).toHaveBeenCalledTimes(1);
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

describe("a Bedrock mod's namespace (the spike's BPQ12)", () => {
  it('is named from the folder with Bedrock’s characters only: no - or .', async () => {
    const fs = createMemoryFileSystem();
    const outcome = await newSession(fs).session.newProject({
      targetId: defaultTargetId,
      edition: 'bedrock',
      folder: '/mods/My-Ruby.Mod v2',
    });
    expect(outcome.ok).toBe(true);
    const saved = JSON.parse(new TextDecoder().decode(await fs.readFile('msm.project.json'))) as {
      namespaces: string[];
    };
    expect(saved.namespaces).toEqual(['my_ruby_mod_v2']);
    for (const namespace of saved.namespaces) expect(namespace).toMatch(/^[a-z0-9_]+$/);
  });
});

describe('mods made before the question', () => {
  it('every project fixture and example is Java with no setting and no problem', () => {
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
      expect(settings[EDITION_SETTING], file).toBeUndefined();
      expect(readProjectEdition(settings), file).toEqual({ edition: 'java', problems: [] });
    }
  });

  it('a new Java mod has no setting; one made for Bedrock has it', async () => {
    const javaFs = createMemoryFileSystem();
    await newSession(javaFs).session.newProject({ targetId: defaultTargetId, edition: 'java' });
    const java = JSON.parse(
      new TextDecoder().decode(await javaFs.readFile('msm.project.json')),
    ) as {
      settings: Record<string, Json>;
    };
    expect(java.settings[EDITION_SETTING]).toBeUndefined();

    const bedrockFs = createMemoryFileSystem();
    await newSession(bedrockFs).session.newProject({
      targetId: defaultTargetId,
      edition: 'bedrock',
    });
    const bedrock = JSON.parse(
      new TextDecoder().decode(await bedrockFs.readFile('msm.project.json')),
    ) as { settings: Record<string, Json> };
    expect(bedrock.settings[EDITION_SETTING]).toBe('bedrock');
  });
});
