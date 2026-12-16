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
  BEDROCK_THING,
  CHOOSE_EDITION_LABEL,
  EDITION_CHOICES,
  EDITION_QUESTION,
  editionHasLoaders,
  editionOffered,
  editionTargetId,
  editionTargets,
  makesBedrock,
  NO_BEDROCK_VERSION_LINE,
  offeredEdition,
} from '../../src/renderer/src/components/wizard/edition-choice';
import { NOT_YET_THINGS } from '../../src/renderer/src/components/wizard/wizard-model';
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

  it('reads Bedrock by the version picker’s own line, so the two cannot drift', () => {
    expect(NOT_YET_THINGS.some((entry) => entry.thing === BEDROCK_THING)).toBe(true);
  });

  it('gives a Bedrock mod no loader question, a Both mod its Java side’s', () => {
    expect(editionHasLoaders('java')).toBe(true);
    expect(editionHasLoaders('both')).toBe(true);
    expect(editionHasLoaders('bedrock')).toBe(false);
  });
});

describe('the versions by the presence of Bedrock facts (D-b)', () => {
  it('offers only versions with Bedrock facts to a Bedrock or Both mod', () => {
    const offered = [withoutBedrock, withBedrock];
    expect(makesBedrock(withBedrock)).toBe(true);
    expect(makesBedrock(withoutBedrock)).toBe(false);
    expect(editionTargets('java', offered).map((t) => t.id)).toEqual(['mc-98.0', 'mc-99.0']);
    expect(editionTargets('bedrock', offered).map((t) => t.id)).toEqual(['mc-99.0']);
    expect(editionTargetId('both', offered, withoutBedrock.id)).toBe(withBedrock.id);
    expect(editionTargetId('java', offered, withoutBedrock.id)).toBe(withoutBedrock.id);
  });

  it('falls back to Java when no version can make Bedrock add-ons', () => {
    expect(editionOffered('bedrock', [withoutBedrock])).toBe(false);
    expect(editionOffered('java', [withoutBedrock])).toBe(true);
    expect(offeredEdition('both', [withoutBedrock])).toBe('java');
  });

  it('reads the built-in versions by their facts, never their ids', () => {
    const bedrock = builtIn.filter((facts) => makesBedrock(facts));
    expect(bedrock.length).toBeGreaterThan(0);
    for (const facts of builtIn) {
      expect(makesBedrock(facts), facts.id).toBe(
        !NOT_YET_THINGS.filter((entry) => !entry.has(facts, undefined))
          .map((entry) => entry.thing)
          .includes(BEDROCK_THING),
      );
    }
    // The default Bedrock version is the picker's own choice among them.
    const chosen = editionTargetId('bedrock', builtIn, defaultTargetId);
    expect(bedrock.map((facts) => facts.id)).toContain(chosen);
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
    await user.click(screen.getByTestId('new-project-dialog-submit'));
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
    await user.click(screen.getByTestId('new-project-dialog-submit'));
    expect(onCreate.mock.calls[0]?.[0]).toMatchObject({ edition: 'bedrock', targetId: 'mc-99.0' });
    expect(onCreate.mock.calls[0]?.[0].loaders).toBeUndefined();
  });

  it('keeps the loader question for Both and sends both choices', async () => {
    const { onCreate, user } = renderNewProject([withBedrock], withBedrock.id);
    await user.click(screen.getByTestId('edition-choice-both'));
    expect(screen.getByTestId('loader-choice')).toBeTruthy();
    await user.click(screen.getByTestId('new-project-dialog-submit'));
    expect(onCreate.mock.calls[0]?.[0]).toMatchObject({ edition: 'both', targetId: 'mc-99.0' });
  });

  it('opens with Bedrock chosen when asked (New project for Bedrock…)', async () => {
    const { onCreate, user } = renderNewProject([withBedrock], withBedrock.id, 'bedrock');
    expect((screen.getByTestId('edition-choice-bedrock') as HTMLInputElement).checked).toBe(true);
    await user.click(screen.getByTestId('new-project-dialog-submit'));
    expect(onCreate.mock.calls[0]?.[0].edition).toBe('bedrock');
  });

  it('greys Bedrock when no version offered can make Bedrock add-ons, and stays on Java', async () => {
    const { onCreate, user } = renderNewProject([withoutBedrock], withoutBedrock.id, 'bedrock');
    expect((screen.getByTestId('edition-choice-bedrock') as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByTestId('edition-choice-reason').textContent).toBe(NO_BEDROCK_VERSION_LINE);
    await user.click(screen.getByTestId('new-project-dialog-submit'));
    expect(onCreate.mock.calls[0]?.[0].edition).toBeUndefined();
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
        bedrockOffered={makesBedrock(withoutBedrock)}
        reason="Minecraft 98.0 cannot make Bedrock add-ons yet"
      />,
    );
    expect((screen.getByTestId('edition-choice-bedrock') as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByTestId('edition-choice-reason').textContent).toBe(
      'Minecraft 98.0 cannot make Bedrock add-ons yet',
    );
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
