/**
 * The truth test of Copy a building in the AI helper (ADR 0145 D6 part 2, A12; ADR 0125 D7;
 * brief B1124): a sibling of `ai-prompt-truth.test.ts`.
 *
 * - The request that travels with the photos (`buildingPlanRequest()`): every count and limit it
 *   names is `@msm/buildings`' own (the plan's schema, the largest building), every number in
 *   its text is one of them or lies inside one, and it stays within its 2,400 characters.
 * - The tool: main hands the loop the lean schema and the plan's checker; the scripted call of
 *   the B1114 spike comes through unchanged, an unknown field and a material with both a colour
 *   and a block are refused before the app sees them, and only a photo run is offered the tool.
 * - The system prompt's paragraph: at most 450 characters, its labels the constants', the
 *   budget untouched.
 * - The labels: the card's are in its component's words; the dialog's and the menu's are checked
 *   as soon as those files exist (B1125, B1127).
 *
 * Each check answers the facts it finds false, so the cases at the end prove that it bites.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import {
  AI_TOOL_NAMES,
  type AiEvent,
  type AiModelScript,
  type AiStartRequest,
  type AiToolRequest,
  APP_MAP_COPY_A_BUILDING_MAX,
  aiModelScriptSchema,
  BUILDING_PLAN_REQUEST_FACTS,
  BUILDING_PLAN_REQUEST_LABELS,
  BUILDING_PLAN_REQUEST_MAX,
  BUILDING_PLAN_TOOL_DESCRIPTION,
  BUILDING_PLAN_TOOL_NAME,
  type BuildingPlanTool,
  buildingPlanRequest,
  buildingPlanToolParam,
  COPY_A_BUILDING_LABELS,
  DEFAULT_AI_SETTINGS,
  ScriptedModelClient,
  systemPrompt,
  toolParams,
} from '@msm/ai';
import { describe, expect, it } from 'vitest';
import { type AiSender, createAiService } from '../src/main/ai/ai-service';
import { labelInSource, readRepoFile } from './ai-prompt-truth-sources';

// ---------------------------------------------------------------------------------------------
// `@msm/buildings`, read from its source by path: the app takes the package as a dependency
// with B1123, and this file's imports become `@msm/buildings` and `@msm/buildings/plan` then.
// Until then the shapes it reads are written out here.

/** A node of the plan's plain-data schema, as loosely as this file reads it. */
interface PlanSchemaNode {
  type?: string;
  const?: string | number;
  enum?: string[];
  minimum?: number;
  maximum?: number;
  maxItems?: number;
  items?: PlanSchemaNode;
  properties?: Record<string, PlanSchemaNode>;
  anyOf?: PlanSchemaNode[];
}

type PlanCheck =
  | { ok: true; value: unknown }
  | { ok: false; issues: { path: string; message: string }[] };

interface PlanModule {
  BUILDING_PLAN_PROPOSAL_SCHEMA: PlanSchemaNode;
  BUILDING_PLAN_SCHEMA: PlanSchemaNode;
  buildingPlanProposalJsonSchema(form?: 'full' | 'lean'): PlanSchemaNode;
  checkBuildingPlan(value: unknown): PlanCheck;
  checkBuildingPlanProposal(value: unknown): PlanCheck;
  DEFAULT_FLOOR_HEIGHT: number;
  DEFAULT_PITCH: number;
  LEAN_DESCRIPTIONS: readonly string[];
  MAX_PLAN_FLOOR_HEIGHT: number;
  MAX_PLAN_MASSES: number;
  PLAN_FOOTPRINT_SHAPES: readonly string[];
  PLAN_ROOF_SHAPES: readonly string[];
  PLAN_SAIL_LENGTHS: readonly [number, number];
}

const BUILDINGS = new URL('../../packages/buildings/src/', import.meta.url).href;
const {
  BUILDING_PLAN_PROPOSAL_SCHEMA,
  BUILDING_PLAN_SCHEMA,
  buildingPlanProposalJsonSchema,
  checkBuildingPlan,
  checkBuildingPlanProposal,
  DEFAULT_FLOOR_HEIGHT,
  DEFAULT_PITCH,
  LEAN_DESCRIPTIONS,
  MAX_PLAN_FLOOR_HEIGHT,
  MAX_PLAN_MASSES,
  PLAN_FOOTPRINT_SHAPES,
  PLAN_ROOF_SHAPES,
  PLAN_SAIL_LENGTHS,
} = (await import(/* @vite-ignore */ `${BUILDINGS}plan/index.ts`)) as PlanModule;
const { BUILDING_LIMITS } = (await import(/* @vite-ignore */ `${BUILDINGS}model/index.ts`)) as {
  BUILDING_LIMITS: { size: readonly number[] };
};

const ROOT = new URL('../../', import.meta.url);
const CARD_WORDS = 'app/src/renderer/src/components/ai/building-plan-card.ts';
const DIALOG = 'app/src/renderer/src/copybuilding';
const MENU = 'app/src/main/menu.ts';

type Facts = typeof BUILDING_PLAN_REQUEST_FACTS;

// ---------------------------------------------------------------------------------------------
// Reading the plan's schema.

function child(node: PlanSchemaNode | undefined, ...path: string[]): PlanSchemaNode {
  let at = node;
  for (const key of path) {
    if (at === undefined) break;
    at = key === '[]' ? at.items : at.properties?.[key];
  }
  if (at === undefined) throw new Error(`The plan's schema has no ${path.join('.')}.`);
  return at;
}

const MASS = child(BUILDING_PLAN_SCHEMA, 'masses', '[]');

function range(node: PlanSchemaNode): [number, number] {
  if (node.type !== 'integer') throw new Error('not a whole number');
  return [node.minimum ?? Number.NaN, node.maximum ?? Number.NaN];
}

function words(node: PlanSchemaNode): readonly string[] {
  if (node.anyOf !== undefined) return node.anyOf.flatMap((variant) => words(variant));
  return node.enum ?? [];
}

function most(node: PlanSchemaNode): number {
  if (node.type !== 'array') throw new Error('not a list');
  return node.maxItems ?? Number.NaN;
}

function outlines(): string[] {
  const forms = child(MASS, 'footprint').anyOf;
  if (forms === undefined) throw new Error('the outline is not a choice');
  return forms.map((variant) => String(child(variant, 'shape').const ?? ''));
}

function polygonCorners(): number {
  const polygon = child(MASS, 'footprint').anyOf?.find(
    (variant) => child(variant, 'shape').const === 'polygon',
  );
  return most(child(polygon, 'corners'));
}

// ---------------------------------------------------------------------------------------------
// The checks. Each answers the facts it finds false.

/** The request's facts against `@msm/buildings`. */
function falseFacts(facts: Facts): string[] {
  const wrong: string[] = [];
  const same = (name: string, said: unknown, real: unknown): void => {
    if (JSON.stringify(said) !== JSON.stringify(real)) {
      wrong.push(`${name}: says ${JSON.stringify(said)}, the code has ${JSON.stringify(real)}`);
    }
  };
  same('version', facts.version, child(BUILDING_PLAN_SCHEMA, 'version').const);
  same('masses', facts.masses, most(child(BUILDING_PLAN_SCHEMA, 'masses')));
  same('masses', facts.masses, MAX_PLAN_MASSES);
  same('outlines', facts.outlines, outlines());
  same('outlines', facts.outlines, PLAN_FOOTPRINT_SHAPES);
  same('corners', facts.corners, polygonCorners());
  same('floorHeight.usual', facts.floorHeight.usual, DEFAULT_FLOOR_HEIGHT);
  same('floorHeight.most', facts.floorHeight.most, range(child(MASS, 'floorHeight'))[1]);
  same('floorHeight.most', facts.floorHeight.most, MAX_PLAN_FLOOR_HEIGHT);
  same('size', facts.size, BUILDING_LIMITS.size);
  same('roofs', facts.roofs, words(child(MASS, 'roof', 'shape')));
  same('roofs', facts.roofs, PLAN_ROOF_SHAPES);
  same('pitch', [facts.pitch.least, facts.pitch.most], range(child(MASS, 'roof', 'pitch')));
  same('pitch.usual', facts.pitch.usual, DEFAULT_PITCH);
  same('ridges', facts.ridges, words(child(MASS, 'roof', 'ridge')));
  same('overhang', facts.overhang, range(child(MASS, 'roof', 'overhang')));
  same('windowPatterns', facts.windowPatterns, most(child(MASS, 'windows')));
  same('windowFloors', facts.windowFloors, words(child(MASS, 'windows', '[]', 'floors')));
  same('doors', facts.doors, most(child(MASS, 'doors')));
  same('doorPlaces', facts.doorPlaces, words(child(MASS, 'doors', '[]', 'place')));
  same('doorWidth', facts.doorWidth, range(child(MASS, 'doors', '[]', 'width')));
  same('doorHeight', facts.doorHeight, range(child(MASS, 'doors', '[]', 'height')));
  same('chimneys', facts.chimneys, most(child(MASS, 'extras', 'chimneys')));
  same('sails', facts.sails, range(child(MASS, 'extras', 'sails', 'length')));
  same('sails', facts.sails, PLAN_SAIL_LENGTHS);
  return wrong;
}

/**
 * The numbers the request's text may hold: the facts', and the plain-words ranges, each inside
 * the limit it explains (a floor of 3 to 4 m, a low and a steep pitch, no overhang).
 */
function allowedNumbers(facts: Facts): Set<number> {
  const allowed = new Set<number>([
    facts.version,
    facts.masses,
    facts.corners,
    facts.floorHeight.usual,
    facts.floorHeight.most,
    ...facts.size,
    facts.pitch.least,
    facts.pitch.most,
    facts.pitch.usual,
    ...facts.overhang,
    facts.windowPatterns,
    facts.doors,
    ...facts.doorWidth,
    ...facts.doorHeight,
    facts.chimneys,
    ...facts.sails,
  ]);
  const [floorLeast, floorMost] = range(child(MASS, 'floorHeight'));
  for (const metres of [3, 4]) if (metres >= floorLeast && metres <= floorMost) allowed.add(metres);
  for (const degrees of [20, 30, 50, 65]) {
    if (degrees >= facts.pitch.least && degrees <= facts.pitch.most) allowed.add(degrees);
  }
  return allowed;
}

/** The numbers in the request's text that no fact gives. */
function strayNumbers(text: string, facts: Facts): string[] {
  const allowed = allowedNumbers(facts);
  // "#rrggbb" is a pattern, not a number; ids hold none.
  return (text.match(/\d+/g) ?? []).filter((digits) => !allowed.has(Number(digits)));
}

/** Every property name and every word of a choice in a schema. */
function schemaWords(node: PlanSchemaNode, into = new Set<string>()): Set<string> {
  for (const word of node.enum ?? []) into.add(word);
  if (typeof node.const === 'string') into.add(node.const);
  for (const [name, property] of Object.entries(node.properties ?? {})) {
    into.add(name);
    schemaWords(property, into);
  }
  if (node.items !== undefined) schemaWords(node.items, into);
  for (const variant of node.anyOf ?? []) schemaWords(variant, into);
  return into;
}

/**
 * What the request's text gets wrong about the plan's fields: a part's field it does not name,
 * and a word written as code (`floorHeight`, `front_to_back`) that the schema does not have.
 */
function strayWords(text: string): string[] {
  const wrong = Object.keys(MASS.properties ?? {}).filter(
    (name) => name !== 'name' && name !== 'footprint' && !text.includes(name),
  );
  const known = schemaWords(BUILDING_PLAN_PROPOSAL_SCHEMA);
  known.add(BUILDING_PLAN_TOOL_NAME);
  known.add('create_elements');
  for (const word of text.match(/\b[a-z]+(?:[A-Z][a-z]+|_[a-z]+)+\b/g) ?? []) {
    if (!known.has(word)) wrong.push(word);
  }
  return wrong;
}

/** The labels a source does not show. */
function missingLabels(source: string, labels: readonly string[]): string[] {
  return labels.filter((label) => !labelInSource(source, label));
}

function readTree(path: string): string {
  const folder = new URL(`${path}/`, ROOT);
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
    .map((entry) => readFileSync(new URL(`${entry.parentPath}/${entry.name}`, 'file://'), 'utf8'))
    .join('\n');
}

const exists = (path: string): boolean => existsSync(new URL(path, ROOT));

// ---------------------------------------------------------------------------------------------
// The tool as main hands it over.

/** What main gives the service: the lean schema and the plan's own checker. */
const REAL_TOOL: BuildingPlanTool = {
  inputSchema: buildingPlanProposalJsonSchema('lean') as unknown as Record<string, unknown>,
  check: checkBuildingPlanProposal,
};

const SCRIPT = aiModelScriptSchema.parse(
  JSON.parse(readRepoFile('app/test/fixtures/ai/building-plan.script.json')),
) as AiModelScript;

function scriptedInput(): { plan: Record<string, unknown>; note: string } {
  for (const turn of SCRIPT.turns) {
    if (!('content' in turn)) continue;
    for (const block of turn.content) {
      if (block.type === 'tool_use' && block.name === BUILDING_PLAN_TOOL_NAME) {
        return block.input as { plan: Record<string, unknown>; note: string };
      }
    }
  }
  throw new Error('The script has no propose_building_plan call.');
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([key, entry]) => [key, sortKeys(entry)]),
    );
  }
  return value;
}

interface ServiceRun {
  /** The tool names of each request the model was sent. */
  tools: string[][];
  /** The tool requests the renderer was asked to run. */
  requests: AiToolRequest[];
  /** The tool results the model read, parsed. */
  results: { isError: boolean; value: unknown }[];
  events: AiEvent[];
}

/** One run through main's service with a scripted model, the renderer answering every tool. */
async function serviceRun(
  input: unknown,
  options: { photoRun: boolean; tool: boolean },
): Promise<ServiceRun> {
  const client = new ScriptedModelClient({
    turns: [
      { content: [{ type: 'tool_use', name: BUILDING_PLAN_TOOL_NAME, input }] },
      { content: [{ type: 'text', text: 'Done.' }] },
    ],
  });
  const service = createAiService({
    keyStore: {
      status: async () => ({ set: true, tail: 'test', encryptionAvailable: true }),
      set: async () => {},
      clear: async () => {},
      read: async () => 'key',
    },
    settings: async () => structuredClone(DEFAULT_AI_SETTINGS),
    loadClient: async () => client,
    scriptedClient: client,
    ...(options.tool ? { buildingPlanTool: () => REAL_TOOL } : {}),
  });
  const out: ServiceRun = { tools: [], requests: [], results: [], events: [] };
  const finished = new Promise<void>((resolve) => {
    const sender: AiSender = {
      isDestroyed: () => false,
      send(_channel, payload) {
        const { runId, event } = payload as { runId: string; event: AiEvent };
        out.events.push(event);
        if (event.type === 'tool_request') {
          out.requests.push(event.request);
          // The service waits for the answer right after this event: answer on the next turn.
          const requestId = event.request.requestId;
          setTimeout(() => {
            void service.toolResult(runId, {
              requestId,
              content: JSON.stringify({ proposed: true }),
              isError: false,
            });
          }, 0);
        }
        if (event.type === 'done') resolve();
      },
    };
    const request: AiStartRequest = {
      runId: 'run-1',
      conversationId: 'conv-1',
      mode: 'chat',
      text: 'Read my photos.',
      contextBlocks: [buildingPlanRequest()],
      ...(options.photoRun ? { photoRun: true as const } : {}),
    };
    void service.newConversation('conv-1').then(() => service.start(request, sender));
  });
  await finished;
  out.tools = client.requests.map((request) =>
    (request.tools ?? []).map((tool) => (tool as { name: string }).name),
  );
  const second = client.requests[1]?.messages.at(-1);
  if (second !== undefined && Array.isArray(second.content)) {
    for (const block of second.content) {
      if (block.type === 'tool_result') {
        out.results.push({
          isError: block.is_error === true,
          value: JSON.parse(typeof block.content === 'string' ? block.content : 'null'),
        });
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------

describe('the request that travels with the photos', () => {
  const text = buildingPlanRequest();

  it('names only counts and limits the plan really has', () => {
    expect(falseFacts(BUILDING_PLAN_REQUEST_FACTS)).toEqual([]);
  });

  it('holds no number that is not one of them', () => {
    expect(strayNumbers(text, BUILDING_PLAN_REQUEST_FACTS)).toEqual([]);
  });

  it('names the plan’s fields as the schema spells them', () => {
    expect(strayWords(text)).toEqual([]);
    for (const shape of [...PLAN_FOOTPRINT_SHAPES, ...PLAN_ROOF_SHAPES]) {
      expect(text).toMatch(new RegExp(`\\b${shape}\\b`));
    }
  });

  it('stays within its 2,400 characters', () => {
    expect(BUILDING_PLAN_REQUEST_MAX).toBe(2400);
    expect(text.length).toBeLessThanOrEqual(BUILDING_PLAN_REQUEST_MAX);
  });

  it('says what a plan cannot do and never promises an exact copy', () => {
    expect(text).toContain('What a plan cannot do');
    expect(text).toContain('never claim it is exact');
    // What the generator has no field for (ADR 0145 A13, limit CL13).
    const fields = JSON.stringify(BUILDING_PLAN_SCHEMA);
    for (const absent of ['arch', 'balcon', 'dormer', 'taper', 'ornament']) {
      expect(fields).not.toContain(absent);
      expect(text).toContain(absent);
    }
  });
});

describe('the labels', () => {
  it('of the card are the card’s own words', () => {
    const source = readRepoFile(CARD_WORDS);
    expect(
      missingLabels(source, [BUILDING_PLAN_REQUEST_LABELS.card, BUILDING_PLAN_REQUEST_LABELS.open]),
    ).toEqual([]);
    expect(buildingPlanRequest()).toContain(`"${BUILDING_PLAN_REQUEST_LABELS.card}"`);
  });

  // The dialog (B1125) and its photo source (B1127) are not merged while this brief runs: the
  // check starts by itself when their folder exists.
  it.skipIf(!exists(DIALOG))('of the dialog are in the dialog’s source', () => {
    expect(
      missingLabels(readTree(DIALOG), [
        COPY_A_BUILDING_LABELS.copy,
        ...COPY_A_BUILDING_LABELS.sources,
        COPY_A_BUILDING_LABELS.read,
        BUILDING_PLAN_REQUEST_LABELS.add,
      ]),
    ).toEqual([]);
  });

  it.skipIf(!readRepoFile(MENU).includes(COPY_A_BUILDING_LABELS.copy))(
    'of the File menu’s entry ends in an ellipsis',
    () => {
      expect(labelInSource(readRepoFile(MENU), `${COPY_A_BUILDING_LABELS.copy}…`)).toBe(true);
    },
  );

  it('are the same in the request and the system prompt', () => {
    expect(COPY_A_BUILDING_LABELS.sources).toContain(BUILDING_PLAN_REQUEST_LABELS.fromPhotos);
    expect(buildingPlanRequest()).toContain(`"${BUILDING_PLAN_REQUEST_LABELS.fromPhotos}"`);
    expect(buildingPlanRequest()).toContain(`"${COPY_A_BUILDING_LABELS.read}"`);
    expect(buildingPlanRequest()).toContain(`"${BUILDING_PLAN_REQUEST_LABELS.add}"`);
  });
});

describe('the system prompt’s paragraph', () => {
  const prompt = systemPrompt();
  const paragraph = prompt
    .split('\n')
    .filter((line) => line.startsWith(`- ${COPY_A_BUILDING_LABELS.copy}:`));

  it('is one paragraph of at most 450 characters', () => {
    expect(paragraph).toHaveLength(1);
    expect(APP_MAP_COPY_A_BUILDING_MAX).toBe(450);
    expect(paragraph[0]?.length).toBeLessThanOrEqual(APP_MAP_COPY_A_BUILDING_MAX);
  });

  it('says what it is, where it is and that photos are read through Read my photos', () => {
    const text = paragraph[0] ?? '';
    expect(text).toContain(`File, "${COPY_A_BUILDING_LABELS.copy}…"`);
    for (const source of COPY_A_BUILDING_LABELS.sources) expect(text).toContain(`"${source}"`);
    expect(text).toContain(`"${COPY_A_BUILDING_LABELS.read}"`);
    expect(text).toContain('never make a building from a photo with create_elements');
  });

  it('leaves the guidance and the tool to the photo run, and the budget alone', () => {
    expect(prompt).not.toContain(BUILDING_PLAN_TOOL_NAME);
    expect(prompt).not.toContain('masses');
    expect(prompt.length).toBeLessThanOrEqual(110_400);
  });
});

describe('the tool main hands a photo run', () => {
  it('is the lean schema: descriptions only where the name does not say it', () => {
    const lean = JSON.stringify(REAL_TOOL.inputSchema);
    const full = JSON.stringify(buildingPlanProposalJsonSchema('full'));
    expect(lean.length).toBeLessThan(full.length);
    // ADR 0145 A12: about 7,300 characters in the spike; 7,635 with A13's spire and sails.
    expect(lean.length).toBeLessThanOrEqual(7_700);
    const described = new Set<string>();
    const walk = (node: unknown, name: string): void => {
      if (Array.isArray(node)) {
        for (const entry of node) walk(entry, name);
        return;
      }
      if (typeof node !== 'object' || node === null) return;
      const record = node as Record<string, unknown>;
      if (typeof record.description === 'string') described.add(name);
      for (const [key, value] of Object.entries(record)) {
        if (key === 'properties' && typeof value === 'object' && value !== null) {
          for (const [property, entry] of Object.entries(value)) walk(entry, property);
        } else walk(value, name);
      }
    };
    walk(REAL_TOOL.inputSchema, '');
    expect([...described].sort()).toEqual([...LEAN_DESCRIPTIONS].sort());
  });

  it('is offered after the catalogue, and an ordinary run’s tools are the catalogue’s', () => {
    const param = buildingPlanToolParam(REAL_TOOL);
    expect(param.name).toBe('propose_building_plan');
    expect(param.description).toBe(BUILDING_PLAN_TOOL_DESCRIPTION);
    const names = (tools: ReturnType<typeof toolParams>): string[] =>
      tools.map((tool) => (tool as { name: string }).name);
    expect(names(toolParams([], REAL_TOOL))).toEqual([...AI_TOOL_NAMES, BUILDING_PLAN_TOOL_NAME]);
    expect(names(toolParams())).toEqual(AI_TOOL_NAMES);
    expect(AI_TOOL_NAMES).toHaveLength(27);
  });

  it('takes the spike’s scripted call unchanged', () => {
    const input = scriptedInput();
    const checked = checkBuildingPlanProposal(input);
    expect(checked.ok).toBe(true);
    if (!checked.ok) return;
    // Nothing added, dropped or changed: only the order of the keys.
    expect(sortKeys(checked.value)).toEqual(sortKeys(input));
    // The plan editor's load of what it saved gives the same plan.
    const { plan } = checked.value as { plan: unknown };
    const reloaded = checkBuildingPlan(JSON.parse(JSON.stringify(sortKeys(plan))));
    expect(reloaded.ok).toBe(true);
    if (reloaded.ok) expect(reloaded.value).toEqual(plan);
  });
});

describe('a photo run through main', () => {
  it('offers the tool and hands the renderer the checked plan', async () => {
    const input = scriptedInput();
    const run = await serviceRun(input, { photoRun: true, tool: true });
    expect(run.tools).toHaveLength(2);
    for (const names of run.tools) {
      expect(names).toEqual([...AI_TOOL_NAMES, BUILDING_PLAN_TOOL_NAME]);
    }
    expect(run.requests).toHaveLength(1);
    expect(run.requests[0]?.name).toBe(BUILDING_PLAN_TOOL_NAME);
    expect(sortKeys(run.requests[0]?.input)).toEqual(sortKeys(input));
    expect(run.results).toEqual([{ isError: false, value: { proposed: true } }]);
  });

  it.each([
    [
      'an unknown field',
      (input: ReturnType<typeof scriptedInput>) => {
        (input.plan as { colour?: string }).colour = '#ffffff';
      },
      'plan.colour',
      'Unknown field "colour".',
    ],
    [
      'a material with a colour and a block',
      (input: ReturnType<typeof scriptedInput>) => {
        const mass = (input.plan.masses as { walls: Record<string, string> }[])[0];
        if (mass !== undefined) mass.walls.block = 'minecraft:stone_bricks';
      },
      'plan.masses[0].walls',
      'Give a colour or a block, not both.',
    ],
    [
      'nine masses',
      (input: ReturnType<typeof scriptedInput>) => {
        const masses = input.plan.masses as unknown[];
        input.plan.masses = Array.from({ length: MAX_PLAN_MASSES + 1 }, () => masses[0]);
      },
      'plan.masses',
      'Must have from 1 to 8 entries.',
    ],
  ])('refuses %s before the renderer sees it', async (_name, spoil, path, message) => {
    const input = structuredClone(scriptedInput());
    spoil(input);
    const run = await serviceRun(input, { photoRun: true, tool: true });
    expect(run.requests).toHaveLength(0);
    expect(run.results).toHaveLength(1);
    expect(run.results[0]?.isError).toBe(true);
    const value = run.results[0]?.value as { INVALID_INPUT: { path: string; message: string }[] };
    expect(value.INVALID_INPUT).toContainEqual({ path, message });
  });

  it.each([
    { photoRun: false, tool: true },
    { photoRun: true, tool: false },
  ])('is the only run with the tool (%o)', async (options) => {
    const run = await serviceRun(scriptedInput(), options);
    for (const names of run.tools) expect(names).toEqual(AI_TOOL_NAMES);
    expect(run.requests).toHaveLength(0);
    expect(run.results).toEqual([
      {
        isError: true,
        value: { UNKNOWN_TOOL: BUILDING_PLAN_TOOL_NAME, received: scriptedInput() },
      },
    ]);
  });

  it('has a script for the e2e whose every turn the scripted client takes', () => {
    expect(SCRIPT.turns).toHaveLength(2);
    expect(scriptedInput().plan.name).toBe('Gabled cottage');
    const last = SCRIPT.turns.at(-1);
    expect(last !== undefined && 'content' in last && last.content[0]?.type).toBe('text');
  });
});

describe('the checks bite', () => {
  const facts = (patch: (draft: Record<string, unknown>) => void): Facts => {
    const draft = structuredClone(BUILDING_PLAN_REQUEST_FACTS) as unknown as Record<
      string,
      unknown
    >;
    patch(draft);
    return draft as unknown as Facts;
  };

  it('on a count the plan does not have', () => {
    expect(
      falseFacts(
        facts((draft) => {
          draft.masses = 9;
        }),
      ),
    ).toEqual(['masses: says 9, the code has 8', 'masses: says 9, the code has 8']);
  });

  it('on a roof shape or a limit that is not the code’s', () => {
    expect(
      falseFacts(
        facts((draft) => {
          draft.roofs = ['flat', 'gable'];
        }),
      ),
    ).toHaveLength(2);
    expect(
      falseFacts(
        facts((draft) => {
          draft.size = [512, 256, 512];
        }),
      ),
    ).toEqual(['size: says [512,256,512], the code has [512,384,512]']);
    expect(
      falseFacts(
        facts((draft) => {
          draft.pitch = { least: 10, most: 90, usual: 40 };
        }),
      ),
    ).toEqual(['pitch: says [10,90], the code has [10,75]']);
  });

  it('on a number in the text that no fact gives', () => {
    const text = buildingPlanRequest().replace('up to 8 masses', 'up to 9 masses');
    expect(strayNumbers(text, BUILDING_PLAN_REQUEST_FACTS)).toEqual(['9']);
    expect(strayNumbers('a pitch of 80', BUILDING_PLAN_REQUEST_FACTS)).toEqual(['80']);
  });

  it('on a field the text no longer names, and on a label a source does not show', () => {
    expect(strayWords(buildingPlanRequest().replaceAll('cornerPosts', 'corner posts'))).toEqual([
      'cornerPosts',
    ]);
    expect(strayWords(`${buildingPlanRequest()} Give a roofColour.`)).toEqual(['roofColour']);
    expect(
      missingLabels("const WORDS = { title: 'A building from photos' };", [
        'A building from your photos',
      ]),
    ).toEqual(['A building from your photos']);
  });
});
