/**
 * Bedrock's field notes and Things to fix, worked out from the project's plan (ADR 0160 D3;
 * B1436): each note's place by its pointer (a field, a list item, a group's head, the Studio's
 * head, the Name section), Things to fix's codes, severities and words, the name Bedrock takes for
 * **Fix it**, the namespaces Bedrock refuses, and the Name field's rule as the user types. Made-up
 * plans and facts only.
 */
import type { Element, Project, ResourceLocation } from '@msm/core';
import { ProblemCodes } from '@msm/core';
import type { BedrockIdentifierFacts } from '@msm/plugin-api';
import { describe, expect, it, vi } from 'vitest';
import {
  BEDROCK_IDENTIFIER,
  BEDROCK_LEFT_OUT,
  bedrockProblems,
  bedrockSafeId,
  elementNotes,
  groupedNotes,
  keepToBedrockName,
  lineNote,
  notesBase,
  renameForBedrock,
} from '../../../src/renderer/src/bedrock-project/notes';
import type {
  BedrockProjectLine,
  BedrockProjectPlan,
  BedrockProjectPlanElement,
} from '../../../src/shared/bedrock-export';

const RULES: BedrockIdentifierFacts = {
  pattern: '^[a-z0-9_]+$',
  replaced: ['-', '.', '/'],
  replacement: '_',
  reserved: ['minecon', 'minecraft'],
  maxLength: null,
};

function element(id: string, kind = 'msm:block', data: Element['data'] = {}): Element {
  return {
    formatVersion: 1,
    id: id as ResourceLocation,
    kind,
    data,
    meta: { createdAt: '2026-12-17T00:00:00.000Z' },
  };
}

function project(elements: readonly Element[], edition = 'bedrock'): Project {
  const spaces = new Map<string, Element[]>();
  for (const one of elements) {
    const name = one.id.slice(0, one.id.indexOf(':'));
    spaces.set(name, [...(spaces.get(name) ?? []), one]);
  }
  return {
    formatVersion: 1,
    name: 'Ruby',
    namespaces: [...spaces].map(([name, list]) => ({ name, elements: list, assets: [] })),
    targets: ['mc-26.4'],
    plugins: [],
    settings: { 'msm.edition': edition },
  };
}

function planned(
  id: string,
  lines: BedrockProjectLine[],
  bedrockId = id.replace(/[-./](?=[^:]*$)/g, '_'),
  kind = 'msm:block',
): BedrockProjectPlanElement {
  return { id, kind, bedrockId, status: lines.length === 0 ? 'goes' : 'changes', lines };
}

function plan(elements: BedrockProjectPlanElement[]): BedrockProjectPlan {
  return {
    counts: { goes: 0, changes: elements.length, leftOut: 0, carried: 0 },
    elements,
    identifiers: [],
    others: [],
    bedrockVersion: '1.90.0',
    notes: [],
    ms: 1,
  };
}

const ageing: BedrockProjectLine = {
  part: 'its ageing',
  reason: 'no-component',
  words: 'Bedrock has no setting that does this.',
  at: '/components/msm:weathering',
};

describe('where a note is said', () => {
  const data = {
    components: { 'msm:weathering': { stages: 3 }, 'msm:shape': 'slab' },
    goals: [{ type: 'swoop' }, { type: 'roost' }],
    sounds: { break: 'a', place: 'b' },
  };

  it('puts a part with `at` at its field, in words', () => {
    const notes = elementNotes(
      element('ruby:lamp', 'msm:block', data),
      planned('ruby:lamp', [ageing]),
    );
    expect(notes?.fields.get('/components/msm:weathering')).toEqual([
      {
        path: '/components/msm:weathering',
        message: 'Bedrock leaves this out: Bedrock has no setting that does this.',
        severity: 'warning',
      },
    ]);
    expect(notes?.head).toEqual([]);
    expect(notes?.name).toEqual([]);
  });

  it('puts a list item at its item, and a whole list once at its head', () => {
    const one: BedrockProjectLine = {
      part: 'its goal swoop',
      reason: 'no-twin',
      words: 'Bedrock has nothing that works the same way.',
      at: '/goals/0',
    };
    const first = elementNotes(element('ruby:bat', 'msm:entity', data), planned('ruby:bat', [one]));
    expect([...(first?.fields.keys() ?? [])]).toEqual(['/goals/0']);
    const both = elementNotes(
      element('ruby:bat', 'msm:entity', data),
      planned('ruby:bat', [one, { ...one, part: 'its goal roost', at: '/goals/1' }]),
    );
    expect([...(both?.fields.keys() ?? [])]).toEqual(['/goals']);
    expect(both?.fields.get('/goals')?.[0]?.message).toBe(
      'Bedrock leaves all of this out: Bedrock has nothing that works the same way.',
    );
  });

  it('says a group once at its head when every field in it is left out or changed', () => {
    const notes = groupedNotes(
      data,
      new Map([
        ['/sounds/break', [lineNote({ ...ageing, at: '/sounds/break', words: 'One.' })]],
        [
          '/sounds/place',
          [lineNote({ ...ageing, at: '/sounds/place', reason: 'out-of-range', words: 'Two.' })],
        ],
      ]),
    );
    expect([...notes.keys()]).toEqual(['/sounds']);
    expect(notes.get('/sounds')?.[0]?.text).toBe('Bedrock leaves out or changes all of this.');
    // Not when one field of the group is kept, and never the element's whole data.
    const partial = groupedNotes(data, new Map([['/components/msm:shape', [lineNote(ageing)]]]));
    expect([...partial.keys()]).toEqual(['/components/msm:shape']);
    const top = groupedNotes(
      { a: 1, b: 2 },
      new Map([
        ['/a', [lineNote(ageing)]],
        ['/b', [lineNote(ageing)]],
      ]),
    );
    expect([...top.keys()].sort()).toEqual(['/a', '/b']);
  });

  it('says a section once, a whole element and a part with no place at the Studio head', () => {
    const notes = elementNotes(
      element('ruby:lamp', 'msm:block', data),
      planned('ruby:lamp', [
        { part: 'its looks', reason: 'no-twin', words: 'Not on Bedrock.', section: 'looks' },
        {
          part: 'what its blocks hold',
          reason: 'block-state',
          words: 'Bedrock does not get this setting of the block.',
        },
        { reason: 'needs-code', words: '' },
      ]),
    );
    expect(notes?.sections.get('looks')).toEqual(['Bedrock leaves this out: Not on Bedrock.']);
    expect(notes?.head.map((note) => note.headText)).toEqual([
      'Bedrock leaves out what its blocks hold: Bedrock does not get this setting of the block.',
      'Bedrock leaves this out: Bedrock makes this kind of block or item only with code, which the add-on has not.',
    ]);
  });

  it('says a name part at the Name section, never at a field', () => {
    const notes = elementNotes(
      element('ruby:gems/lamp', 'msm:block', data),
      planned('ruby:gems/lamp', [
        {
          part: 'its name on Bedrock',
          reason: 'identifier-changed',
          words: 'Bedrock names take no "/", so each becomes _.',
          section: 'name',
        },
      ]),
    );
    expect(notes?.name.map((note) => note.text)).toEqual([
      'Bedrock changes this: Bedrock names take no "/", so each becomes _.',
    ]);
    expect(notes?.fields.size).toBe(0);
    expect(notes?.bedrockId).toBe('ruby:gems_lamp');
  });

  it('says nothing for an element the plan does not hold', () => {
    expect(elementNotes(element('ruby:lamp'), undefined)).toBeNull();
  });
});

describe('Things to fix in a mod made for Bedrock', () => {
  const lamp = element('ruby:gems/lamp');
  const ore = element('ruby:ore');
  const mod = element('ruby:mod', 'msm:mod');
  const name: BedrockProjectLine = {
    part: 'its name on Bedrock',
    reason: 'identifier-changed',
    words: 'Bedrock names take no "/", so each becomes _.',
    section: 'name',
  };
  const thingName = (ref: { id: string }) => (ref.id === 'ruby:ore' ? 'Ruby ore' : 'Ruby lamp');

  it('has a warning a part with Show me to its field, and a name error with Fix it', () => {
    const findings = bedrockProblems({
      project: project([lamp, ore, mod]),
      plan: plan([planned('ruby:gems/lamp', [name]), planned('ruby:ore', [ageing])]),
      edition: 'bedrock',
      rules: RULES,
      thingName,
    });
    expect(findings.map((finding) => finding.problem)).toEqual([
      {
        severity: 'error',
        code: BEDROCK_IDENTIFIER,
        message:
          'The name of Ruby lamp does not keep to Bedrock\'s rules: Bedrock names take no "/", so each becomes _.',
        elementId: 'ruby:gems/lamp',
        elementKind: 'msm:block',
      },
      {
        severity: 'warning',
        code: BEDROCK_LEFT_OUT,
        message: 'Ruby ore: Bedrock leaves out its ageing. Bedrock has no setting that does this.',
        elementId: 'ruby:ore',
        elementKind: 'msm:block',
        path: '/components/msm:weathering',
      },
    ]);
    expect(findings[0]?.fix).toEqual({
      element: { id: 'ruby:gems/lamp', kind: 'msm:block' },
      newId: 'ruby:gems_lamp',
    });
    expect(findings[1]?.fix).toBeUndefined();
    // The codes are core's.
    expect(BEDROCK_LEFT_OUT).toBe(ProblemCodes.bedrockLeftOut);
    expect(BEDROCK_IDENTIFIER).toBe(ProblemCodes.bedrockIdentifier);
  });

  it('makes a name a warning in a mod made for both', () => {
    const [finding] = bedrockProblems({
      project: project([lamp], 'both'),
      plan: plan([planned('ruby:gems/lamp', [name])]),
      edition: 'both',
      thingName,
    });
    expect(finding?.problem.severity).toBe('warning');
  });

  it('says a whole element left out without a place, and a clash', () => {
    const findings = bedrockProblems({
      project: project([lamp, ore]),
      plan: plan([
        planned('ruby:ore', [{ reason: 'needs-code', words: '' }]),
        planned('ruby:gems/lamp', [
          {
            reason: 'identifier-clash',
            words: 'On Bedrock it would have the same name as Ruby ore.',
            section: 'name',
          },
        ]),
      ]),
      edition: 'bedrock',
      thingName,
    });
    expect(findings[0]?.problem.message).toBe(
      'Bedrock leaves out Ruby ore: Bedrock makes this kind of block or item only with code, which the add-on has not.',
    );
    expect(findings[0]?.problem.path).toBeUndefined();
    expect(findings[1]?.problem.message).toBe(
      'The name of Ruby lamp is not its own on Bedrock: On Bedrock it would have the same name as Ruby ore.',
    );
  });

  it('names a namespace Bedrock refuses or keeps once, on Pack settings', () => {
    const odd = element('ruby-mod:lamp');
    const findings = bedrockProblems({
      project: project([
        odd,
        mod,
        element('minecraft:ruby'),
        element('minecraft:tick', 'minecraft:tag/function'),
      ]),
      plan: plan([
        planned(
          'ruby-mod:lamp',
          [{ ...name, words: 'Bedrock names take no "-", so each becomes _.' }],
          'ruby_mod:lamp',
        ),
      ]),
      edition: 'bedrock',
      rules: RULES,
      thingName,
    });
    // The element's own line is its namespace's, said once for the namespace.
    expect(findings.map((finding) => finding.problem.message)).toEqual([
      "The namespace ruby-mod does not keep to Bedrock's rules: Bedrock names take only lower-case letters, digits and _. Change it in Pack settings.",
      'The namespace minecraft belongs to Minecraft, so Bedrock refuses the new things in it. Give your mod a namespace of its own in Pack settings.',
    ]);
    for (const finding of findings) {
      expect(finding.problem).toMatchObject({
        code: BEDROCK_IDENTIFIER,
        severity: 'error',
        elementId: 'ruby:mod',
        elementKind: 'msm:mod',
      });
    }
    // A namespace of changes to Minecraft's own things alone is not named.
    const tickOnly = bedrockProblems({
      project: project([mod, element('minecraft:tick', 'minecraft:tag/function')]),
      plan: plan([]),
      edition: 'bedrock',
      rules: RULES,
      thingName,
    });
    expect(tickOnly).toEqual([]);
  });
});

describe('a name Bedrock takes', () => {
  it('is the plan’s Bedrock name when it is free, else it with a number', () => {
    const lamp = planned('ruby:gems/lamp', []);
    const taken = planned('ruby:gems_lamp', [], 'ruby:gems_lamp');
    expect(
      bedrockSafeId(
        { id: 'ruby:gems/lamp', kind: 'msm:block' },
        lamp,
        plan([lamp]),
        project([element('ruby:gems/lamp')]),
        RULES,
      ),
    ).toBe('ruby:gems_lamp');
    expect(
      bedrockSafeId(
        { id: 'ruby:gems/lamp', kind: 'msm:block' },
        lamp,
        plan([lamp, taken]),
        project([element('ruby:gems/lamp'), element('ruby:gems_lamp')]),
        RULES,
      ),
    ).toBe('ruby:gems_lamp_2');
  });

  it('is none when the namespace is the trouble', () => {
    const odd = planned('ruby-mod:lamp', [], 'ruby_mod:lamp');
    expect(
      bedrockSafeId(
        { id: 'ruby-mod:lamp', kind: 'msm:block' },
        odd,
        plan([odd]),
        project([]),
        RULES,
      ),
    ).toBeUndefined();
  });
});

describe('the Name field as the user types', () => {
  it('keeps to Bedrock’s rule from the facts', () => {
    expect(keepToBedrockName('Ruby-Mod:Gems/Ruby Lamp.2!', RULES)).toBe(
      'ruby_mod:gems_ruby_lamp_2',
    );
    expect(keepToBedrockName('lamp', RULES)).toBe('lamp');
    expect(keepToBedrockName('', RULES)).toBe('');
    // Another rule from other facts.
    expect(
      keepToBedrockName('a-b.c', {
        ...RULES,
        replaced: ['-'],
        replacement: 'x',
        pattern: '^[a-z.x]+$',
      }),
    ).toBe('axb.c');
  });
});

describe('Fix it on a name', () => {
  it('renames with references once, by the element’s kind, and says a refusal', () => {
    const renameElement = vi.fn(() => ({ renamed: true }));
    expect(
      renameForBedrock(
        { renameElement },
        { id: 'ruby:gems/lamp' as ResourceLocation, kind: 'msm:block' },
        'ruby:gems_lamp',
      ),
    ).toBeNull();
    expect(renameElement).toHaveBeenCalledTimes(1);
    expect(renameElement).toHaveBeenCalledWith('ruby:gems/lamp', 'ruby:gems_lamp', {
      kind: 'msm:block',
    });
    expect(
      renameForBedrock(
        {
          renameElement: () => {
            throw new Error('That id is not allowed.');
          },
        },
        { id: 'ruby:a' as ResourceLocation, kind: 'msm:block' },
        'ruby:b',
      ),
    ).toBe('That id is not allowed.');
    expect(
      renameForBedrock(
        { renameElement: () => ({ renamed: false }) },
        { id: 'ruby:a' as ResourceLocation, kind: 'msm:block' },
        'ruby:b',
      ),
    ).toBe('Another thing in your mod already has that name.');
  });
});

describe('a part form’s place in the element', () => {
  it('is found by identity, and its notes said from there', () => {
    const data = { components: { light: 4, shape: { kind: 'slab' } }, list: [{ a: 1 }] };
    expect(notesBase(data, data)).toBe('');
    expect(notesBase(data, data.components)).toBe('/components');
    expect(notesBase(data, data.components.shape)).toBe('/components/shape');
    expect(notesBase(data, data.list[0])).toBe('/list/0');
    expect(notesBase(data, { light: 4 })).toBeNull();
    expect(notesBase(data, 4)).toBeNull();
    const notes = elementNotes(
      element('ruby:lamp', 'msm:block', data),
      planned('ruby:lamp', [{ ...ageing, at: '/components/light' }]),
    );
    expect(notes?.under(data.components)).toEqual({
      base: '/components',
      fields: new Map([
        [
          '/light',
          [
            {
              path: '/components/light',
              message: 'Bedrock leaves this out: Bedrock has no setting that does this.',
              severity: 'warning',
            },
          ],
        ],
      ]),
    });
    expect(notes?.under(data.list)?.fields.size).toBe(0);
    expect(notes?.under({})).toBeUndefined();
  });
});
