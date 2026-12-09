/**
 * `propose_building_plan` (B1124, ADR 0145 A12): offered only in a photo run and last, checked by
 * the host's checker before the host sees the input, and the request text that travels with the
 * photos. The real schema and checker (`@msm/buildings/plan`) are pinned in the app's truth test;
 * here a small stand-in keeps `@msm/ai` free of that package.
 */
import { describe, expect, it } from 'vitest';
import {
  AI_TOOL_NAMES,
  APP_MAP_COPY_A_BUILDING_MAX,
  aiStartRequestSchema,
  type BetaMessageParam,
  BUILDING_PLAN_REQUEST_LABELS,
  BUILDING_PLAN_REQUEST_MAX,
  BUILDING_PLAN_TOOL_DESCRIPTION,
  BUILDING_PLAN_TOOL_NAME,
  type BuildingPlanTool,
  buildingPlanRequest,
  buildingPlanToolParam,
  COPY_A_BUILDING_LABELS,
  createConversation,
  DEFAULT_AI_MODEL,
  parseBuildingPlanToolInput,
  runAssistant,
  ScriptedModelClient,
  selectPluginTools,
  systemPrompt,
  toolParams,
} from '../src/index';
import { doneEvent, limits, recordingHost, settings, startRequest } from './helpers';

const SCHEMA = {
  type: 'object',
  properties: {
    plan: { type: 'object', properties: {}, additionalProperties: true },
    note: { type: 'string' },
  },
  required: ['plan', 'note'],
  additionalProperties: false,
};

/** A stand-in checker: `{ plan, note }` and nothing else; answers a copy with the keys in order. */
const TOOL: BuildingPlanTool = {
  inputSchema: SCHEMA,
  check(input) {
    const value = input as { plan?: unknown; note?: unknown } | null;
    if (typeof value !== 'object' || value === null) {
      return { ok: false, issues: [{ path: '', message: 'Must be an object.' }] };
    }
    const issues = Object.keys(value)
      .filter((key) => key !== 'plan' && key !== 'note')
      .map((key) => ({ path: key, message: `Unknown field "${key}".` }));
    if (typeof value.note !== 'string') issues.push({ path: 'note', message: 'Missing.' });
    if (issues.length > 0) return { ok: false, issues };
    return { ok: true, value: { plan: value.plan, note: value.note } };
  },
};

const INPUT = { note: 'One floor; the pitch is a guess.', plan: { version: 1 } };

async function run(options: { photoRun: boolean; tool: boolean; input?: unknown }) {
  const client = new ScriptedModelClient({
    turns: [
      {
        content: [
          { type: 'tool_use', name: BUILDING_PLAN_TOOL_NAME, input: options.input ?? INPUT },
        ],
      },
      { content: [{ type: 'text', text: 'I read a cottage.' }] },
    ],
  });
  const host = recordingHost();
  const conversation = createConversation('conv1', DEFAULT_AI_MODEL);
  const result = await runAssistant({
    client,
    conversation,
    request: startRequest(options.photoRun ? { photoRun: true } : {}),
    settings,
    limits: limits(),
    host,
    signal: new AbortController().signal,
    ...(options.tool ? { buildingPlanTool: TOOL } : {}),
  });
  return { client, host, conversation, result };
}

function toolResult(messages: readonly BetaMessageParam[]): { isError: boolean; value: unknown } {
  for (const message of messages) {
    if (message.role !== 'user' || typeof message.content === 'string') continue;
    for (const block of message.content) {
      if (block.type === 'tool_result') {
        return {
          isError: block.is_error === true,
          value: JSON.parse(typeof block.content === 'string' ? block.content : 'null'),
        };
      }
    }
  }
  throw new Error('no tool result');
}

describe('the tool param', () => {
  it('is not a catalogue tool', () => {
    expect(AI_TOOL_NAMES as readonly string[]).not.toContain(BUILDING_PLAN_TOOL_NAME);
    expect(toolParams().map((tool) => (tool as { name: string }).name)).toEqual(AI_TOOL_NAMES);
  });

  it('leaves an ordinary run’s tools as they were, byte for byte', () => {
    expect(JSON.stringify(toolParams([], undefined))).toBe(JSON.stringify(toolParams()));
    const withPlan = toolParams([], TOOL);
    expect(JSON.stringify(withPlan.slice(0, -1))).toBe(JSON.stringify(toolParams()));
  });

  it('comes last, after the catalogue’s tools and the plugins’', () => {
    const plugin = selectPluginTools([
      {
        pluginId: 'tools.board',
        pluginName: 'Board tools',
        tool: 'count',
        description: 'Counts the boards in the mod.',
        input: { type: 'object', properties: {}, additionalProperties: false },
      },
    ]).offered;
    const names = toolParams(plugin, TOOL).map((tool) => (tool as { name: string }).name);
    expect(names).toEqual([...AI_TOOL_NAMES, 'plugin_tools_board_count', BUILDING_PLAN_TOOL_NAME]);
  });

  it('carries the host’s schema as a copy, with eager input streaming', () => {
    const param = buildingPlanToolParam(TOOL);
    expect(param).toEqual({
      name: 'propose_building_plan',
      description: BUILDING_PLAN_TOOL_DESCRIPTION,
      input_schema: SCHEMA,
      eager_input_streaming: true,
    });
    expect(param.input_schema).not.toBe(SCHEMA);
    expect(JSON.stringify(buildingPlanToolParam(TOOL))).toBe(JSON.stringify(param));
  });

  it('keeps its description short', () => {
    expect(BUILDING_PLAN_TOOL_DESCRIPTION.length).toBeLessThanOrEqual(480);
  });
});

describe('parseBuildingPlanToolInput', () => {
  it('answers nothing for another tool or a run without the tool', () => {
    expect(parseBuildingPlanToolInput('create_elements', INPUT, TOOL)).toBeUndefined();
    expect(parseBuildingPlanToolInput(BUILDING_PLAN_TOOL_NAME, INPUT, undefined)).toBeUndefined();
  });

  it('answers the checker’s clean copy, or its issues', () => {
    expect(parseBuildingPlanToolInput(BUILDING_PLAN_TOOL_NAME, INPUT, TOOL)).toEqual({
      ok: true,
      name: BUILDING_PLAN_TOOL_NAME,
      input: { plan: { version: 1 }, note: INPUT.note },
    });
    expect(
      parseBuildingPlanToolInput(BUILDING_PLAN_TOOL_NAME, { ...INPUT, colour: 'red' }, TOOL),
    ).toEqual({
      ok: false,
      error: { INVALID_INPUT: [{ path: 'colour', message: 'Unknown field "colour".' }] },
    });
  });
});

describe('a photo run', () => {
  it('is a start request with photoRun true, and nothing else is', () => {
    expect(aiStartRequestSchema.safeParse(startRequest({ photoRun: true })).success).toBe(true);
    expect(aiStartRequestSchema.safeParse(startRequest()).success).toBe(true);
    expect(aiStartRequestSchema.safeParse({ ...startRequest(), photoRun: false }).success).toBe(
      false,
    );
  });

  it('offers the tool in every request of the run and hands the host the checked input', async () => {
    const { client, host, conversation, result } = await run({ photoRun: true, tool: true });
    expect(result.reason).toBe('end_turn');
    expect(client.requests).toHaveLength(2);
    for (const request of client.requests) {
      expect(request.tools?.map((tool) => (tool as { name: string }).name)).toEqual([
        ...AI_TOOL_NAMES,
        BUILDING_PLAN_TOOL_NAME,
      ]);
    }
    expect(host.requests).toHaveLength(1);
    expect(host.requests[0]?.name).toBe(BUILDING_PLAN_TOOL_NAME);
    // The checker's copy, keys in its order, not the model's.
    expect(JSON.stringify(host.requests[0]?.input)).toBe(
      JSON.stringify({ plan: { version: 1 }, note: INPUT.note }),
    );
    expect(toolResult(conversation.messages).isError).toBe(false);
  });

  it('sends a refused plan back to the model with the checker’s sentences, never to the host', async () => {
    const input = { ...INPUT, extra: 1 };
    const { host, conversation } = await run({ photoRun: true, tool: true, input });
    expect(host.requests).toHaveLength(0);
    expect(toolResult(conversation.messages)).toEqual({
      isError: true,
      value: {
        INVALID_INPUT: [{ path: 'extra', message: 'Unknown field "extra".' }],
        received: input,
      },
    });
  });
});

describe('every other run', () => {
  it.each([
    { photoRun: false, tool: true },
    { photoRun: true, tool: false },
    { photoRun: false, tool: false },
  ])('has the catalogue’s tools only and does not know the tool (%o)', async (options) => {
    const { client, host, conversation, result } = await run(options);
    expect(doneEvent(host.events)?.reason).toBe('end_turn');
    expect(result.reason).toBe('end_turn');
    for (const request of client.requests) {
      expect(JSON.stringify(request.tools)).toBe(JSON.stringify(toolParams()));
    }
    expect(host.requests).toHaveLength(0);
    expect(toolResult(conversation.messages)).toEqual({
      isError: true,
      value: { UNKNOWN_TOOL: BUILDING_PLAN_TOOL_NAME, received: INPUT },
    });
  });
});

describe('buildingPlanRequest', () => {
  const text = buildingPlanRequest();

  it('is the same text on every call, within its budget', () => {
    expect(buildingPlanRequest()).toBe(text);
    expect(text.length).toBeLessThanOrEqual(BUILDING_PLAN_REQUEST_MAX);
    expect(BUILDING_PLAN_REQUEST_MAX).toBe(2400);
  });

  it('says when to call the tool, names the card and never claims an exact copy', () => {
    expect(text).toContain(`call ${BUILDING_PLAN_TOOL_NAME} once with one plan`);
    expect(text).toContain('never use create_elements for it');
    expect(text).toContain(`"${COPY_A_BUILDING_LABELS.read}"`);
    expect(text).toContain(`"${BUILDING_PLAN_REQUEST_LABELS.card}"`);
    expect(text).toContain(`"${BUILDING_PLAN_REQUEST_LABELS.add}"`);
    expect(text).toContain('never claim it is exact');
    for (const topic of ['Sizes:', 'Roofs:', 'Colours:', 'Windows:', 'Doors,', 'Extras:']) {
      expect(text).toContain(topic);
    }
    expect(text).toContain('spire');
    expect(text).toContain('sails');
  });

  it('adds the user’s own words after the guidance, when there are some', () => {
    expect(buildingPlanRequest('  ')).toBe(text);
    expect(buildingPlanRequest(' About 12 metres wide. ')).toBe(
      `${text}\nThe user says: About 12 metres wide.`,
    );
  });
});

describe('the system prompt’s paragraph', () => {
  const line = systemPrompt()
    .split('\n')
    .filter((candidate) => candidate.startsWith(`- ${COPY_A_BUILDING_LABELS.copy}:`));

  it('is one paragraph of at most 450 characters in the app map', () => {
    expect(line).toHaveLength(1);
    expect(APP_MAP_COPY_A_BUILDING_MAX).toBe(450);
    expect(line[0]?.length).toBeLessThanOrEqual(APP_MAP_COPY_A_BUILDING_MAX);
    const lines = systemPrompt().split('\n');
    const at = lines.indexOf(line[0] ?? '');
    expect(lines[at - 1]?.startsWith('- Instances:')).toBe(true);
  });

  it('names the menu entry, the four sources and Read my photos, and not the tool', () => {
    const text = line[0] ?? '';
    expect(text).toContain(`"${COPY_A_BUILDING_LABELS.copy}…"`);
    for (const source of COPY_A_BUILDING_LABELS.sources) expect(text).toContain(`"${source}"`);
    expect(text).toContain(`"${COPY_A_BUILDING_LABELS.read}"`);
    expect(systemPrompt()).not.toContain(BUILDING_PLAN_TOOL_NAME);
  });
});
