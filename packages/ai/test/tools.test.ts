import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  AI_TOOL_NAMES,
  type AiToolInputs,
  type AiToolName,
  ART_RECIPE_NAMES,
  parseToolInput,
  TOOL_CATALOGUE,
  toolParams,
} from '../src/index';

const EXAMPLES: { [N in AiToolName]: AiToolInputs[N] } = {
  project_summary: {},
  list_kinds: {},
  kind_schema: { kind: 'minecraft:recipe' },
  list_elements: { kind: 'msm:block', namespace: 'ruby_tools', filter: 'ore', cursor: '200' },
  read_element: { id: 'ruby_tools:ruby_ore' },
  list_problems: { elementId: 'ruby_tools:ruby_ore', severity: 'error' },
  search_library: { query: 'a blue swrod', limit: 5 },
  list_templates: { kind: 'minecraft:recipe', category: 'Recipes' },
  template_data: { templateId: 'datapack.recipe.shaped', id: 'ruby_tools:ruby_block' },
  list_starters: {},
  target_facts: {},
  upgrade_report: { version: '1.2' },
  bedrock_check: { id: 'ruby_tools:ruby_block', kind: 'msm:block' },
  whats_in_mod: { part: 'adds' },
  performance_check: { function: 'perf_demo:tick' },
  find_template: { words: 'ruby tools' },
  script_api_typings: {},
  pending_changes: {},
  create_elements: {
    elements: [
      { id: 'ruby_tools:ruby', kind: 'msm:item', data: { name: 'Ruby' } },
      { id: 'ruby_tools:ruby_block', kind: 'msm:block', data: {} },
    ],
  },
  update_element: { id: 'ruby_tools:ruby', data: { name: 'Polished ruby' } },
  delete_element: { id: 'ruby_tools:ruby' },
  rename_element: { from: 'ruby_tools:ruby', to: 'ruby_tools:red_gem' },
  create_texture: {
    namespace: 'ruby_tools',
    path: 'item/ruby',
    recipe: 'gem',
    colour: '#d0103a',
    accent: '#f0e0a0',
    finish: 'gem',
    seed: 3,
  },
  add_starter: { starterId: 'custom-mob', namespace: 'ruby_tools', values: { name: 'Ruby Golem' } },
  minecraft_file: {
    way: 'start_from',
    file: 'minecraft:stone_bricks',
    kind: 'minecraft:recipe',
    name: 'Mossy bricks',
  },
  run_checks: { scope: 'pending' },
  propose_plan: {
    title: 'Ruby tools',
    items: [
      {
        itemId: 'mod',
        kind: 'msm:mod',
        elementId: 'ruby_tools:mod',
        summary: 'The mod metadata.',
      },
      {
        itemId: 'ore',
        kind: 'msm:block',
        elementId: 'ruby_tools:ruby_ore',
        summary: 'Ruby ore.',
        dependsOn: ['mod'],
      },
    ],
    assets: [{ namespace: 'ruby_tools', path: 'block/ruby_ore', purpose: 'ore texture' }],
    notes: 'Textures are placeholders.',
  },
  checkpoint: { completedItemIds: ['mod'], nextItemId: 'ore', summary: 'Added the mod element.' },
  note_missing_feature: {
    title: "Set a player's velocity",
    request: 'A launcher that pushes me forward.',
    missing: 'Scripts cannot set velocity.',
    builtInstead: 'A launcher that teleports in small steps.',
  },
};

type SchemaNode = { [key: string]: unknown };

function walk(node: unknown, visit: (n: SchemaNode) => void): void {
  if (Array.isArray(node)) {
    for (const n of node) walk(n, visit);
  } else if (typeof node === 'object' && node !== null) {
    visit(node as SchemaNode);
    for (const v of Object.values(node)) walk(v, visit);
  }
}

describe('tool catalogue', () => {
  it('has the fixed names in group order', () => {
    expect(AI_TOOL_NAMES).toEqual([
      'project_summary',
      'list_kinds',
      'kind_schema',
      'list_elements',
      'read_element',
      'list_problems',
      'search_library',
      'list_templates',
      'template_data',
      'list_starters',
      'target_facts',
      'upgrade_report',
      'bedrock_check',
      'whats_in_mod',
      'performance_check',
      'find_template',
      'script_api_typings',
      'pending_changes',
      'create_elements',
      'update_element',
      'delete_element',
      'rename_element',
      'create_texture',
      'add_starter',
      'minecraft_file',
      'run_checks',
      'propose_plan',
      'checkpoint',
      'note_missing_feature',
    ]);
    const groups = TOOL_CATALOGUE.map((t) => t.group);
    expect(groups).toEqual([...groups].sort((a, b) => order(a) - order(b)));
  });

  it.each(AI_TOOL_NAMES)('%s parses its example input', (name) => {
    const parsed = parseToolInput(name, EXAMPLES[name]);
    expect(parsed).toEqual({ ok: true, name, input: EXAMPLES[name] });
  });

  it('rejects invalid inputs with zod issues and unknown tools by name', () => {
    const bad = parseToolInput('read_element', { id: 'Not An Id' });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error).toHaveProperty('INVALID_INPUT');
    expect(parseToolInput('create_elements', { elements: [] }).ok).toBe(false);
    expect(parseToolInput('create_texture', { ...EXAMPLES.create_texture, pattern: 'x' }).ok).toBe(
      false,
    );
    expect(parseToolInput('create_texture', { ...EXAMPLES.create_texture, recipe: 'x' }).ok).toBe(
      false,
    );
    expect(parseToolInput('run_checks', { scope: 'pending', extra: 1 }).ok).toBe(true);
    expect(parseToolInput('shell', {})).toEqual({ ok: false, error: { UNKNOWN_TOOL: 'shell' } });
  });

  it('create_texture takes a recipe or the older pattern, a seed in range and a finish', () => {
    const base = { namespace: 'frost', path: 'item/frost_sword' };
    expect(parseToolInput('create_texture', { ...base, recipe: 'sword' }).ok).toBe(true);
    expect(parseToolInput('create_texture', { ...base, pattern: 'egg' }).ok).toBe(true);
    expect(parseToolInput('create_texture', base).ok).toBe(false);
    expect(parseToolInput('create_texture', { ...base, recipe: 'sword', seed: -1 }).ok).toBe(false);
    expect(parseToolInput('create_texture', { ...base, recipe: 'sword', seed: 1.5 }).ok).toBe(
      false,
    );
    expect(parseToolInput('create_texture', { ...base, recipe: 'sword', seed: 1_000_000 }).ok).toBe(
      false,
    );
    expect(parseToolInput('create_texture', { ...base, recipe: 'block', finish: 'Metal' }).ok).toBe(
      false,
    );
    expect(parseToolInput('create_texture', { ...base, recipe: 'gem', accent: 'red' }).ok).toBe(
      false,
    );
  });

  it('create_texture still takes every recipe id, drawn by Blockloom or not (ADR 0141 D7)', () => {
    const base = { namespace: 'frost', path: 'item/frost_sword' };
    expect(ART_RECIPE_NAMES).toHaveLength(101);
    for (const recipe of ART_RECIPE_NAMES) {
      expect(parseToolInput('create_texture', { ...base, recipe }).ok, recipe).toBe(true);
    }
  });

  it('search_library takes words, a bounded limit and a cursor (ADR 0124 D12)', () => {
    expect(parseToolInput('search_library', { query: 'ore' }).ok).toBe(true);
    expect(parseToolInput('search_library', { query: 'ore', limit: 25, cursor: '25' }).ok).toBe(
      true,
    );
    expect(parseToolInput('search_library', { query: '' }).ok).toBe(false);
    expect(parseToolInput('search_library', { query: 'x'.repeat(201) }).ok).toBe(false);
    expect(parseToolInput('search_library', { query: 'ore', limit: 0 }).ok).toBe(false);
    expect(parseToolInput('search_library', { query: 'ore', limit: 26 }).ok).toBe(false);
    expect(parseToolInput('search_library', { query: 'ore', limit: 2.5 }).ok).toBe(false);
    expect(parseToolInput('search_library', {}).ok).toBe(false);
    const tool = toolParams().find((t) => t.name === 'search_library');
    expect(tool?.input_schema).toMatchObject({
      type: 'object',
      required: ['query'],
      properties: {
        query: { type: 'string', minLength: 1, maxLength: 200 },
        limit: { type: 'integer', minimum: 1, maximum: 25 },
        cursor: { type: 'string' },
      },
      additionalProperties: false,
    });
    const read = TOOL_CATALOGUE.find((t) => t.name === 'search_library');
    expect(read?.group).toBe('read');
    expect(read?.description).toContain('before list_starters or list_templates');
    expect(read?.description).toContain('ids only');
  });

  it('upgrade_report takes an optional short version and nothing else (ADR 0136 D15)', () => {
    expect(parseToolInput('upgrade_report', {}).ok).toBe(true);
    expect(parseToolInput('upgrade_report', { version: 'mc-1.2' }).ok).toBe(true);
    expect(parseToolInput('upgrade_report', { version: '' }).ok).toBe(false);
    expect(parseToolInput('upgrade_report', { version: 'x'.repeat(41) }).ok).toBe(false);
    const read = TOOL_CATALOGUE.find((t) => t.name === 'upgrade_report');
    expect(read?.group).toBe('read');
    expect(read?.description).toContain('never state another change in Minecraft');
  });

  it('bedrock_check takes an optional id, kind and cursor and never exports (ADR 0155 D15)', () => {
    expect(parseToolInput('bedrock_check', {}).ok).toBe(true);
    expect(parseToolInput('bedrock_check', { id: 'a:b', kind: 'msm:item', cursor: '200' }).ok).toBe(
      true,
    );
    expect(parseToolInput('bedrock_check', { id: 'no colon' }).ok).toBe(false);
    const read = TOOL_CATALOGUE.find((t) => t.name === 'bedrock_check');
    expect(read?.group).toBe('read');
    expect(read?.description).toContain('Nothing is written: only the user exports');
  });

  it('whats_in_mod takes an optional part and cursor and only reads (ADR 0151 D16)', () => {
    expect(parseToolInput('whats_in_mod', {}).ok).toBe(true);
    expect(parseToolInput('whats_in_mod', { part: 'runs', cursor: '50' }).ok).toBe(true);
    expect(parseToolInput('whats_in_mod', { part: 'original' }).ok).toBe(false);
    const read = TOOL_CATALOGUE.find((t) => t.name === 'whats_in_mod');
    expect(read?.group).toBe('read');
    expect(read?.description).toContain('never the original copy of a brought-in file');
  });

  it('find_template takes words and an optional cursor and never adds a template (ADR 0161 D10)', () => {
    expect(parseToolInput('find_template', { words: 'ruby tools' }).ok).toBe(true);
    expect(parseToolInput('find_template', { words: 'house', cursor: '20' }).ok).toBe(true);
    expect(parseToolInput('find_template', {}).ok).toBe(false);
    expect(parseToolInput('find_template', { words: '' }).ok).toBe(false);
    const read = TOOL_CATALOGUE.find((t) => t.name === 'find_template');
    expect(read?.group).toBe('read');
    expect(read?.description).toContain('Nothing while the catalogue is not open');
    expect(read?.description).toContain('Never adds one');
  });

  it('performance_check takes an optional function and cursor and never runs the game (ADR 0154 D12)', () => {
    expect(parseToolInput('performance_check', {}).ok).toBe(true);
    expect(parseToolInput('performance_check', { function: 'a:b/c', cursor: '50' }).ok).toBe(true);
    expect(parseToolInput('performance_check', { function: 'no colon' }).ok).toBe(false);
    const read = TOOL_CATALOGUE.find((t) => t.name === 'performance_check');
    expect(read?.group).toBe('read');
    expect(read?.description).toContain('It never runs the game and never gives milliseconds');
  });

  it.each([
    ['read_element', { id: 'demo:ruby', kind: 'minecraft:item_definition' }],
    ['update_element', { id: 'demo:ruby', kind: 'minecraft:item_definition', data: {} }],
    ['delete_element', { id: 'demo:ruby', kind: 'minecraft:item_definition' }],
    ['rename_element', { from: 'demo:ruby', to: 'demo:gem', kind: 'minecraft:item_definition' }],
  ] as const)('%s takes an optional kind for a shared id (ADR 0156 D7)', (name, input) => {
    expect(parseToolInput(name, input).ok).toBe(true);
    const { kind: _kind, ...withoutKind } = input;
    expect(parseToolInput(name, withoutKind).ok).toBe(true);
    expect(parseToolInput(name, { ...input, kind: 'Not a kind' }).ok).toBe(false);
  });

  it('caps create_elements at 64 elements', () => {
    const element = { id: 'a:b', kind: 'minecraft:recipe', data: {} };
    expect(parseToolInput('create_elements', { elements: Array(64).fill(element) }).ok).toBe(true);
    expect(parseToolInput('create_elements', { elements: Array(65).fill(element) }).ok).toBe(false);
  });

  it('renders deterministic API params without $schema', () => {
    const a = toolParams();
    const b = toolParams();
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a).not.toBe(b);
    expect(a.map((t) => t.name)).toEqual(AI_TOOL_NAMES);
    for (const tool of a) {
      expect(tool.eager_input_streaming).toBe(true);
      expect(tool.input_schema.type).toBe('object');
      expect(tool.input_schema).not.toHaveProperty('$schema');
      expect(tool.description?.length ?? 0).toBeGreaterThan(40);
      expect(JSON.stringify(tool.input_schema)).not.toContain('propertyNames');
      expect(JSON.stringify(tool.input_schema)).not.toContain(String(Number.MAX_SAFE_INTEGER));
    }
  });

  it('closes every object schema with declared properties', () => {
    for (const tool of toolParams()) {
      expect(tool.input_schema.additionalProperties).toBe(false);
      walk(tool.input_schema, (node) => {
        if (node.type === 'object' && typeof node.properties === 'object') {
          expect(node.additionalProperties, `${tool.name}`).toBe(false);
        }
      });
    }
  });

  it('keeps element data a free-form object', () => {
    const create = toolParams().find((t) => t.name === 'create_elements');
    const json = JSON.stringify(create?.input_schema);
    expect(json).toContain('"data":{"type":"object","additionalProperties":true');
  });
});

function order(group: string): number {
  return ['read', 'propose', 'check', 'decide', 'note'].indexOf(group);
}

describe('tool catalogue is frozen (ADR 0055 D11)', () => {
  // The hash last changed with B1463: the read-only find_template after performance_check (ADR
  // 0161 D10: templates other people shared, from the catalogue's list the app keeps, never a
  // download; nothing while the catalogue is not open; it never adds one).
  // Before that with B1295: the read-only performance_check after whats_in_mod (ADR
  // 0154 D12: Will it slow the game?'s levels and findings with their lines, for the mod or one
  // function; it never runs the game and never gives milliseconds).
  // Before that with B1255: the read-only whats_in_mod after bedrock_check (ADR 0151
  // D16: the page What this mod does by part, names and words only, never the original copy),
  // an optional kind on read_element, update_element, delete_element and rename_element with a
  // sentence each about shared ids, and create_elements' id rule naming kinds that may share one
  // (ADR 0156 D7).
  // Before that with B1316: the read-only bedrock_check after upgrade_report (ADR 0155
  // D15: what Export for Bedrock would make of the mod, or of one thing, in the card's words;
  // nothing written, only the user exports).
  // Before that with B1232: the proposal minecraft_file after add_starter (ADR 0150
  // D11: Start from or Change one of Minecraft's own files, by path, id with its kind, or name),
  // and create_texture's description says it is the only way to draw textures, never traced or
  // recoloured from Mojang's (minecraft_file copies one of Minecraft's own when the user asks).
  // Before that with B961: create_texture's recipe description lists only Blockloom's
  // recipes and both descriptions say any other recipe gets a plain placeholder (ADR 0141 D7);
  // list_starters says Blockloom draws the starters' block faces.
  // Before that with B825: the read-only upgrade_report after target_facts (ADR 0136
  // D15: the helper reads a move through the report). Before that with B669: the read-only search_library (ADR 0124 D12) before
  // list_templates. Before that with B557: create_texture's recipe list gained the lucky block, flag
  // and timer of the game flows (ADR 0117 D2). Before that with B682: propose_plan is called first only for a whole mod or more
  // than three main things (ADR 0125 D2), and no description says "placeholder" or "changeset"
  // (D13). Before that with B539: create_texture's recipe list gained the boat, the boat
  // bodies and the villager clothes (ADR 0110, ADR 0107 D5, ADR 0112 D2). Before that with B518:
  // create_texture's recipe list gained the strand, stalk,
  // lichen, dripleaf and pot of the plant flows (ADR 0103, ADR 0112 D2). Before that with B508: create_texture's recipe list gained the nine pattern
  // pictures of the data-only flows (ADR 0106 D4), kept equal to the library's ART_RECIPE_IDS.
  // Before that with B498: create_texture draws MSM's Minecraft-like art from a recipe (with the
  // older pattern still accepted), a second colour, a finish and a seed, and its description and
  // add_starter's and list_starters' no longer call the pictures placeholders (ADR 0092 D15).
  // B950 changed create_texture's and propose's descriptions for core 1.17.0 (every recipe but the
  // lucky block drawn).
  it('has 29 tools in the documented order with unchanged schemas', () => {
    expect(TOOL_CATALOGUE.map((tool) => tool.name)).toEqual([...AI_TOOL_NAMES]);
    expect(TOOL_CATALOGUE).toHaveLength(29);
    expect(createHash('sha256').update(JSON.stringify(TOOL_CATALOGUE)).digest('hex')).toBe(
      'e7a6ea9e00d80ce520142e15e7cc512127cd40cdf52a379ee6c442fca1c7519a',
    );
  });
});
