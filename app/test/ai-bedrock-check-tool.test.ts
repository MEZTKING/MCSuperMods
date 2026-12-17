/**
 * The AI helper's `bedrock_check` (ADR 0155 D15, B1316): what Export for Bedrock would make of the
 * mod, in the card's words, each thing left out or changed with its lines and the sentence why
 * (the lowering's own, else its reason's, B1317); one thing by its id; never a file, never an
 * export. Main is a fake platform answering a made-up plan of MSM's own.
 */

import { createMemoryFileSystem } from '@msm/core';
import type { BedrockAddonPlan, BedrockElementRef } from '@msm/exporters/bedrock-addon';
import { describe, expect, it, vi } from 'vitest';
import {
  BEDROCK_CHECK_NO_EXPORT,
  bedrockCheckOne,
  bedrockCheckWhole,
} from '../src/renderer/src/ai/bedrock-check-tool';
import { createToolExecutor } from '../src/renderer/src/ai/tool-executor';
import { PendingChangeset } from '../src/renderer/src/changeset/changeset';
import { BEDROCK_WORDS } from '../src/renderer/src/components/bedrock-export/export-bedrock-model';
import { ON_BEDROCK_WORDS } from '../src/renderer/src/components/bedrock-export/on-bedrock-model';
import { BEDROCK_REASON_WORDS } from '../src/renderer/src/session/plain-problems-bedrock';
import type {
  BedrockExportPlanAnswer,
  BedrockExportPlatform,
  BedrockExportRequest,
} from '../src/shared/bedrock-export';
import { newSession } from './session-fixture';

const ruby: BedrockElementRef = { id: 'ruby_mod:ruby', kind: 'msm:item' };
const lamp: BedrockElementRef = { id: 'ruby_mod:ruby_lamp', kind: 'msm:block' };
const door: BedrockElementRef = { id: 'ruby_mod:ruby_door', kind: 'msm:block' };
const model: BedrockElementRef = { id: 'ruby_mod:ruby_lamp', kind: 'minecraft:model' };

/** A made-up plan: one thing goes, one with changes, one left out, one carried. */
function fakePlan(): BedrockAddonPlan {
  return {
    goes: [ruby],
    goesWithChanges: [lamp],
    leftOut: [
      { element: door, reason: 'needs-code', words: '' },
      {
        element: lamp,
        part: 'its sound',
        reason: 'not-checked',
        words: 'Its sound is not checked.',
      },
    ],
    elements: [
      {
        ...door,
        name: 'Ruby door',
        bedrockId: 'ruby_mod:ruby_door',
        part: 'blocks',
        status: 'left-out',
      },
      {
        ...lamp,
        name: 'Ruby lamp',
        bedrockId: 'ruby_mod:ruby_lamp',
        part: 'blocks',
        status: 'changes',
      },
      {
        ...model,
        name: 'Ruby lamp model',
        bedrockId: 'ruby_mod:ruby_lamp',
        part: 'other',
        status: 'carried',
      },
      { ...ruby, name: 'Ruby', bedrockId: 'ruby_mod:ruby', part: 'items', status: 'goes' },
    ],
    counts: {
      blocks: 1,
      items: 1,
      recipes: 0,
      loot: 0,
      pictures: 0,
      sounds: 0,
      words: 0,
      mobs: 0,
      functions: 0,
      structures: 0,
      other: 0,
    },
    shared: { pictures: 2, sounds: 0, languages: 1 },
    bedrockVersion: '26.60',
    notes: [],
  };
}

interface Fake extends BedrockExportPlatform {
  plans: BedrockExportRequest[];
}

function fakePlatform(answer: BedrockExportPlanAnswer = { ok: true, plan: fakePlan() }): Fake {
  const refuse = vi.fn(() => Promise.reject(new Error('never asked by bedrock_check')));
  const fake: Fake = {
    plans: [],
    facts: vi.fn(async () => ({ ok: true as const, facts: {} as never })),
    plan: vi.fn(async (request: BedrockExportRequest) => {
      fake.plans.push(request);
      return answer;
    }),
    build: refuse,
    previewElement: refuse,
    openInMinecraft: refuse,
    showInFolder: refuse,
  };
  return fake;
}

async function setUp(platform: BedrockExportPlatform | null) {
  const { session } = newSession(createMemoryFileSystem(), {}, { validationDelay: 0 });
  await session.newProject();
  const changeset = new PendingChangeset();
  const execute = createToolExecutor(
    session,
    changeset,
    {
      proposePlan: async () => ({ decision: 'revise', items: [], comments: '' }),
      checkpoint: async () => 'continue',
    },
    { bedrockExport: platform },
  );
  const call = async (input: unknown) => {
    const result = await execute(
      { requestId: 'r', toolUseId: 't', name: 'bedrock_check', input },
      new AbortController().signal,
    );
    // biome-ignore lint/suspicious/noExplicitAny: tool results are parsed JSON, read loosely in tests
    return { result, value: JSON.parse(result.content) as any };
  };
  return { session, changeset, call };
}

describe('bedrock_check from a plan', () => {
  it('says the card’s lines, the counts and the limits of the whole mod', () => {
    const check = bedrockCheckWhole(fakePlan());
    expect(check.version).toBe('For Bedrock 26.60 or newer.');
    expect(check.summary).toBe(
      '1 thing goes to Bedrock as it is, 1 goes with changes and 1 is left out.',
    );
    expect(check.counts).toEqual(['1 block', '1 item', '2 pictures', '1 language of words']);
    expect(check).toMatchObject({ goes: 1, goesWithChanges: 1, leftOut: 1, carried: 1 });
    expect(check.limits).toBe(BEDROCK_WORDS.limits);
  });

  it('lists what is left out first, then what goes with changes, each line with why', () => {
    const { things } = bedrockCheckWhole(fakePlan());
    expect(things.map((thing) => thing.name)).toEqual(['Ruby door', 'Ruby lamp']);
    expect(things[0]).toMatchObject({
      status: 'left-out',
      says: ON_BEDROCK_WORDS.leftOut,
      lines: [{ reason: 'needs-code', sentence: BEDROCK_REASON_WORDS['needs-code'] }],
    });
    expect(things[1]?.lines).toEqual([
      { part: 'its sound', reason: 'not-checked', sentence: 'Its sound is not checked.' },
    ]);
  });

  it('gives each line the field or section it is said at (B1443, ADR 0160 D9)', () => {
    const plan = fakePlan();
    const placed: BedrockAddonPlan = {
      ...plan,
      leftOut: [
        ...plan.leftOut.map((line) =>
          line.part === 'its sound' ? { ...line, at: '/sound', section: 'sounds' } : line,
        ),
        {
          element: lamp,
          part: 'its name',
          reason: 'identifier-changed',
          words: 'Its name changes.',
          section: 'name',
        },
      ],
    };
    const one = bedrockCheckOne(placed, lamp.id, lamp.kind);
    expect(one.lines).toEqual([
      {
        part: 'its sound',
        reason: 'not-checked',
        sentence: 'Its sound is not checked.',
        at: '/sound',
        section: 'sounds',
      },
      expect.objectContaining({ part: 'its name', section: 'name' }),
    ]);
    expect(one.lines[1]).not.toHaveProperty('at');
    // A line without a place says none, as before.
    expect(bedrockCheckWhole(plan).things[0]?.lines[0]).not.toHaveProperty('at');
  });

  it('answers one thing by id, by its kind when two share the id', () => {
    expect(bedrockCheckOne(fakePlan(), ruby.id, undefined)).toMatchObject({
      name: 'Ruby',
      status: 'goes',
      says: ON_BEDROCK_WORDS.goes,
      bedrockId: 'ruby_mod:ruby',
      lines: [],
    });
    expect(() => bedrockCheckOne(fakePlan(), lamp.id, undefined)).toThrow(/Several things/);
    expect(bedrockCheckOne(fakePlan(), lamp.id, 'minecraft:model')).toMatchObject({
      status: 'carried',
      says: ON_BEDROCK_WORDS.carried,
    });
    expect(() => bedrockCheckOne(fakePlan(), 'ruby_mod:mod', undefined)).toThrow(
      /not among the things/,
    );
  });
});

describe('bedrock_check through the executor (ADR 0155 D15)', () => {
  it('gathers the mod, asks main for the plan only, and changes nothing', async () => {
    const platform = fakePlatform();
    const { call, changeset, session } = await setUp(platform);
    const before = session.snapshot.project;
    const { result, value } = await call({});
    expect(result.isError).not.toBe(true);
    expect(platform.plans).toHaveLength(1);
    expect(platform.plans[0]?.targetId).toBe(session.target.id);
    expect(platform.build).not.toHaveBeenCalled();
    expect(platform.previewElement).not.toHaveBeenCalled();
    expect(value.summary).toContain('1 is left out');
    expect(value.items.map((thing: { name: string }) => thing.name)).toEqual([
      'Ruby door',
      'Ruby lamp',
    ]);
    expect(value.nextCursor).toBeUndefined();
    expect(JSON.stringify(value)).not.toMatch(/\.png|\.json|assets\//);
    expect(changeset.items).toHaveLength(0);
    expect(session.snapshot.project).toBe(before);
  });

  it('answers one thing, and asks for the kind when the id is shared', async () => {
    const { call } = await setUp(fakePlatform());
    const one = await call({ id: door.id });
    expect(one.value).toMatchObject({ name: 'Ruby door', status: 'left-out' });
    const shared = await call({ id: lamp.id });
    expect(shared.result.isError).toBe(true);
    expect(shared.value.error.code).toBe('ambiguous');
    expect(shared.value.error.choices).toEqual([
      { id: lamp.id, kind: 'msm:block' },
      { id: lamp.id, kind: 'minecraft:model' },
    ]);
    const missing = await call({ id: 'ruby_mod:nothing' });
    expect(missing.value.error.code).toBe('not_found');
  });

  it('says main’s refusal, or that this window cannot work it out', async () => {
    const refused = await setUp(
      fakePlatform({ ok: false, code: 'no-facts', message: 'No add-on for this version.' }),
    );
    const answer = await refused.call({});
    expect(answer.result.isError).toBe(true);
    expect(answer.value.error).toMatchObject({
      code: 'bedrock_unavailable',
      message: 'No add-on for this version.',
    });
    const none = await setUp(null);
    const noWindow = await none.call({});
    expect(noWindow.value.error).toMatchObject({
      code: 'bedrock_unavailable',
      message: BEDROCK_CHECK_NO_EXPORT,
    });
  });
});
