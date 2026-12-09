// @vitest-environment happy-dom
/**
 * Rules where MSM's Fabric mod is not (ADR 0144 D9, D10; B1104): the note `rules.needs-jar`
 * narrowed to the rules a data pack cannot play, with its counts read from the sidecar on the
 * expanded rule books, and **What this becomes**' two host lines a rule, from `ruleRoutes`.
 */
import type { Element, Json, JsonObject, Project, ResourceLocation } from '@msm/core';
import { compileOverlays, RULES_KIND } from '@msm/plugin-rules';
import { builtInTargets } from '@msm/targets';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { mcfunctionProjectIds } from '../../src/renderer/src/session/mcfunction-problems';
import {
  RulesSessionProblemCodes,
  rulesNeedJarProblem,
} from '../../src/renderer/src/session/rules-view';
import {
  bookOnHosts,
  dataPackLine,
  HOST_WORDS,
  paperLine,
  WhatThisBecomes,
} from '../../src/renderer/src/studios/rules/WhatThisBecomes';

afterEach(cleanup);

const [bundle] = builtInTargets;
const target = bundle?.target as NonNullable<typeof bundle>['target'];

const element = (kind: string, id: string, data: Json): Element =>
  ({ formatVersion: 1, id: id as ResourceLocation, kind, data, meta: {} }) as unknown as Element;

const projectOf = (...elements: Element[]): Project =>
  ({
    formatVersion: 1,
    name: 'Demo',
    targets: [],
    plugins: [],
    settings: {},
    namespaces: [{ name: 'demo', elements, assets: [] }],
  }) as unknown as Project;

const ARENA = element('msm:area', 'demo:arena', {
  dimension: 'minecraft:overworld',
  from: [10, 60, -4],
  name: 'Arena',
  to: [-6, 80, 12],
});

/** Made only of commands on a games trigger: a data pack function on both hosts. */
const ENTERED: JsonObject = {
  do: [{ step: 'show_message', text: ['In!'] }],
  key: 'entered',
  when: { subject: 'demo:arena', trigger: 'area_entered' },
};
/** A player trigger with a counter: the plugin's script on Paper, nothing in a data pack. */
const CHATTED: JsonObject = {
  do: [{ amount: 1, counter: 'lines', scope: 'player', step: 'add_to_counter' }],
  key: 'chatted',
  when: { trigger: 'player_chatted' },
};
/** A step only the mod has, on a vanilla mob: left out on both hosts. */
const WAVE: JsonObject = {
  do: [{ animation: 'wave', step: 'play_animation' }],
  key: 'wave',
  when: { subject: 'minecraft:cow', trigger: 'any_mob_used' },
};
const OFF: JsonObject = { ...CHATTED, enabled: false, key: 'off' };

const book = (id: string, ...rules: JsonObject[]): Element =>
  element(RULES_KIND, id, {
    counters: [{ name: 'lines', scope: 'player', start: 0 }],
    format: 1,
    rules,
  });

/** The project as the export lowers it: each book's copy with the compiler's overlay. */
function expandedOf(project: Project): Project {
  const elements = project.namespaces.flatMap((namespace) => namespace.elements);
  const books = elements.filter((one) => one.kind === RULES_KIND);
  const overlays = compileOverlays(books, elements, target);
  return {
    ...project,
    namespaces: project.namespaces.map((namespace) => ({
      ...namespace,
      elements: namespace.elements.map((one) => {
        const overlay = overlays.get(one.id);
        return overlay === undefined
          ? one
          : {
              ...one,
              data: { ...(one.data as JsonObject), generated_overlay: overlay as unknown as Json },
            };
      }),
    })),
  } as Project;
}

const note = (project: Project) => rulesNeedJarProblem(project, expandedOf(project));

describe('rules.needs-jar, narrowed (ADR 0144 D9)', () => {
  it('counts the rules that need the mod and the ones that play from the data pack', () => {
    const project = projectOf(ARENA, book('demo:rules', ENTERED, CHATTED, WAVE, OFF));
    expect(note(project)).toEqual({
      severity: 'info',
      code: RulesSessionProblemCodes.needsJar,
      elementId: 'demo:rules',
      message: 'Rules that need MSM’s Fabric mod: 2 of 3. Rules that play from the data pack: 1.',
    });
  });

  it('says nothing when every rule plays from the data pack, or none is turned on', () => {
    expect(note(projectOf(ARENA, book('demo:rules', ENTERED)))).toBeUndefined();
    expect(note(projectOf(ARENA, book('demo:rules', OFF)))).toBeUndefined();
    expect(note(projectOf(ARENA))).toBeUndefined();
  });

  it('says so when none plays from the data pack', () => {
    expect(note(projectOf(book('demo:rules', CHATTED, WAVE)))?.message).toBe(
      'Rules that need MSM’s Fabric mod: 2 of 2. Rules that play from the data pack: 0.',
    );
  });

  it('counts across books and points at the first book with a rule that needs the mod', () => {
    const project = projectOf(
      ARENA,
      book('demo:a_fine', ENTERED),
      book('demo:b_mixed', { ...ENTERED, key: 'again' }, CHATTED),
    );
    const found = note(project);
    expect(found?.elementId).toBe('demo:b_mixed');
    expect(found?.message).toBe(
      'Rules that need MSM’s Fabric mod: 1 of 3. Rules that play from the data pack: 2.',
    );
  });

  it('keeps a general sentence when it is not handed the expanded project', () => {
    const project = projectOf(ARENA, book('demo:rules', ENTERED));
    expect(rulesNeedJarProblem(project)).toEqual(
      expect.objectContaining({
        code: 'rules.needs-jar',
        elementId: 'demo:rules',
        message: 'Some rules need MSM’s Fabric mod.',
      }),
    );
    expect(rulesNeedJarProblem(projectOf(ARENA))).toBeUndefined();
  });
});

describe('What this becomes on a Paper server and in a data pack (ADR 0144 D10)', () => {
  it('says each enabled rule’s two lines, in rule order', () => {
    const project = projectOf(ARENA, book('demo:rules', ENTERED, CHATTED, WAVE, OFF));
    expect(bookOnHosts(project, 'demo:rules', target)).toEqual([
      {
        key: 'entered',
        sentence: expect.stringMatching(/^When .*Arena.*\.$/),
        paper: 'plays as a data pack function, even without the plugin.',
        dataPack: 'plays as a data pack function, with no mod and no plugin.',
      },
      {
        key: 'chatted',
        sentence: expect.stringMatching(/^When /),
        paper: 'runs by the plugin, as a script.',
        dataPack: 'left out. This rule needs MSM’s Fabric mod or a Paper server.',
      },
      {
        key: 'wave',
        sentence: expect.stringMatching(/^When /),
        paper: 'left out. Playing an animation needs MSM’s Fabric mod.',
        dataPack: 'left out. Playing an animation needs MSM’s Fabric mod.',
      },
    ]);
  });

  it('keeps one book’s rules apart from another’s and is empty without enabled rules', () => {
    const project = projectOf(ARENA, book('demo:a', OFF), book('demo:b', ENTERED));
    expect(bookOnHosts(project, 'demo:a', target)).toEqual([]);
    expect(bookOnHosts(project, 'demo:b', target).map((rule) => rule.key)).toEqual(['entered']);
  });

  it('agrees with the sidecar the exporters read', () => {
    const project = projectOf(ARENA, book('demo:rules', ENTERED, CHATTED, WAVE));
    const elements = project.namespaces.flatMap((namespace) => namespace.elements);
    const sidecar = compileOverlays([elements[1] as Element], elements, target).get(
      'demo:rules' as ResourceLocation,
    )?.sidecar as { rules: { paper: string; datapack: string }[] };
    const lines = bookOnHosts(project, 'demo:rules', target);
    expect(sidecar.rules.map((row) => row.paper === 'left_out')).toEqual(
      lines.map((line) => line.paper.startsWith(HOST_WORDS.leftOut)),
    );
    expect(sidecar.rules.map((row) => row.datapack === 'function')).toEqual(
      lines.map((line) => line.dataPack === HOST_WORDS.inPack),
    );
  });

  it('words a command’s event and a row without a reason', () => {
    const row = { book: 'demo:rules' as ResourceLocation, index: 0, key: 'k', sentence: 's.' };
    expect(paperLine({ ...row, route: 'event', paper: true, runs: true })).toBe(
      'runs by the plugin, as its command’s event.',
    );
    expect(paperLine({ ...row, route: 'script', paper: false, runs: false })).toBe('left out.');
    expect(dataPackLine({ ...row, route: 'script', paper: true, runs: false })).toBe(
      'left out. This rule needs MSM’s Fabric mod or a Paper server.',
    );
  });
});

describe('the drawer What this becomes', () => {
  it('shows the two lines under each rule, after the Fabric lines', () => {
    const project = projectOf(ARENA, book('demo:rules', ENTERED, WAVE));
    render(<WhatThisBecomes project={project} bookId="demo:rules" target={target} />);
    const drawer = screen.getByTestId('rules-what-this-becomes');
    // Fabric's part is as it was: the script the mod runs.
    expect(screen.getByTestId('rules-script')).toBeTruthy();
    expect(drawer.textContent).toContain('Without MSM’s Fabric mod');
    expect(screen.getAllByTestId('rules-on-paper').map((line) => line.textContent)).toEqual([
      'On a Paper server: plays as a data pack function, even without the plugin.',
      'On a Paper server: left out. Playing an animation needs MSM’s Fabric mod.',
    ]);
    expect(screen.getAllByTestId('rules-in-data-pack').map((line) => line.textContent)).toEqual([
      'In a data pack or a Map: plays as a data pack function, with no mod and no plugin.',
      'In a data pack or a Map: left out. Playing an animation needs MSM’s Fabric mod.',
    ]);
  });

  it('says so when no rule is turned on', () => {
    const project = projectOf(ARENA, book('demo:rules', OFF));
    render(<WhatThisBecomes project={project} bookId="demo:rules" target={target} />);
    expect(screen.getByTestId('rules-on-hosts').textContent).toContain('No rule is turned on.');
  });
});

describe('the function checker knows what the rules’ run functions make (B1099’s note)', () => {
  /** A rule made only of commands that keeps a number and shows a boss bar. */
  const overlayOf = (rules: JsonObject[]): Project =>
    expandedOf(projectOf(ARENA, book('demo:rules', ...rules)));

  it('reads the objective and boss bar ids from an expanded rule book', () => {
    const expanded = overlayOf([ENTERED]);
    const copy = expanded.namespaces[0]?.elements[1] as Element;
    // Stand-in names on the real overlay: the checker reads them whatever rule made them.
    const data = copy.data as { generated_overlay: { names: Record<string, string[]> } };
    data.generated_overlay.names = { objective: ['demo.msm_rules'], bossbar: ['demo:rules_round'] };
    const ids = mcfunctionProjectIds(expanded);
    expect(ids.objective).toEqual(['demo.msm_rules']);
    expect(ids.bossbar).toEqual(['demo:rules_round']);
  });

  it('adds nothing for a saved book, which carries no overlay', () => {
    const ids = mcfunctionProjectIds(projectOf(ARENA, book('demo:rules', ENTERED)));
    expect(ids.objective).toBeUndefined();
    expect(ids.bossbar).toBeUndefined();
  });
});
