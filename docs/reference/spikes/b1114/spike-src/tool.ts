/**
 * B1114 spike (throwaway): the tool `propose_building_plan` as the catalogue would send it, its
 * size, a scripted model call checked against it (zod as the loop does, and the JSON Schema with
 * Ajv as the API sees it), and the editor's round trip of the checked plan. No model is called.
 */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generate } from './generate.ts';
import { proposeBuildingPlanInput, z } from './schema.ts';

const out = fileURLToPath(new URL('../results/', import.meta.url));

/** A copy of `normaliseJsonSchema` in `packages/ai/src/tools/catalogue.ts` (B1114 imports no product code). */
function normalise(node: unknown, top = true): unknown {
  const isNode = (v: unknown): v is Record<string, unknown> =>
    typeof v === 'object' && v !== null && !Array.isArray(v);
  if (Array.isArray(node)) return node.map((n) => normalise(n, false));
  if (!isNode(node)) return node;
  const o: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(node)) {
    if (top && k === '$schema') continue;
    if (k === 'propertyNames' && isNode(v) && v.type === 'string') continue;
    if (k === 'maximum' && v === Number.MAX_SAFE_INTEGER) continue;
    if (k === 'minimum' && v === Number.MIN_SAFE_INTEGER) continue;
    if (k === 'additionalProperties' && isNode(v) && Object.keys(v).length === 0) {
      o[k] = true;
      continue;
    }
    o[k] = normalise(v, false);
  }
  if (o.type === 'object' && isNode(o.properties) && o.additionalProperties === undefined)
    o.additionalProperties = false;
  return o;
}

const DESCRIPTION =
  'Proposes a building plan read from the photos the user gave: up to eight masses, each an outline in blocks (one block is one metre), floors, walls, a roof, windows, doors and extras. Colours are #rrggbb read from the photos; the app picks the blocks. Give sizes from what the user said or by counting floors. The plan opens in the plan editor beside the photos, where the user fixes it; nothing is added until they press Add to project. Say in note what you were unsure of.';

const schema = normalise(z.toJSONSchema(proposeBuildingPlanInput)) as Record<string, unknown>;
const schemaText = JSON.stringify(schema);
const toolParam = {
  name: 'propose_building_plan',
  description: DESCRIPTION,
  input_schema: schema,
  eager_input_streaming: true,
};
writeFileSync(`${out}propose_building_plan.schema.json`, `${JSON.stringify(schema, null, 2)}\n`);

// The scripted model output: what a model reading two photos of a cottage might send (as text,
// the way the API streams a tool input), including fields in a different order than the editor.
const scripted = `{"note":"Two photos of the same cottage. I took the width as 9 m from the user's words and counted one floor; the roof pitch is a guess.","plan":{"masses":[{"roof":{"material":{"colour":"#3a3d42"},"shape":"gable","pitch":50,"overhang":1},"floors":1,"footprint":{"width":9,"depth":6,"shape":"rectangle"},"walls":{"colour":"#e8e4da"},"windows":[{"count":2,"sides":["front","back"]},{"count":1,"sides":["left","right"]}],"doors":[{"side":"front"}],"extras":{"chimneys":[{"x":0,"z":3,"above":2}]},"floorHeight":4}],"name":"Gabled cottage","version":1}}`;

const ajvRoot = createRequire(
  fileURLToPath(new URL('../../../../../node_modules/.pnpm/ajv@8.20.0/node_modules/ajv/package.json', import.meta.url)),
);
const Ajv2020 = ajvRoot('./dist/2020.js').default;
const ajv = new Ajv2020({ allErrors: true, strict: false });
const validate = ajv.compile(schema);

const input = JSON.parse(scripted);
const zodResult = proposeBuildingPlanInput.safeParse(input);
const ajvOk = validate(input) as boolean;

/** The editor's load and save: the checked plan held as it came, written back with sorted keys. */
function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (typeof v === 'object' && v !== null)
    return Object.fromEntries(
      Object.entries(v as Record<string, unknown>)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, x]) => [k, sortKeys(x)]),
    );
  return v;
}
const inEditor = zodResult.success ? sortKeys(zodResult.data.plan) : undefined;
const saved = JSON.stringify(inEditor);
const reloaded = proposeBuildingPlanInput.shape.plan.safeParse(JSON.parse(saved));
const unchanged =
  reloaded.success && JSON.stringify(sortKeys(reloaded.data)) === JSON.stringify(sortKeys(input.plan));
const blocksSame =
  zodResult.success && reloaded.success
    ? JSON.stringify([...generate(zodResult.data.plan).blocks].sort()) ===
      JSON.stringify([...generate(reloaded.data).blocks].sort())
    : false;

// Inputs a model might get wrong, each refused with the reason the loop would send back.
const bad: Record<string, unknown> = {
  'nine masses': { note: '', plan: { ...input.plan, masses: Array(9).fill(input.plan.masses[0]) } },
  'a colour by name': {
    note: '',
    plan: { ...input.plan, masses: [{ ...input.plan.masses[0], walls: { colour: 'white' } }] },
  },
  'a pitch of 90': {
    note: '',
    plan: {
      ...input.plan,
      masses: [{ ...input.plan.masses[0], roof: { ...input.plan.masses[0].roof, pitch: 90 } }],
    },
  },
  'colour and block both': {
    note: '',
    plan: {
      ...input.plan,
      masses: [{ ...input.plan.masses[0], walls: { colour: '#ffffff', block: 'minecraft:stone' } }],
    },
  },
  'an unknown field': {
    note: '',
    plan: { ...input.plan, masses: [{ ...input.plan.masses[0], gargoyles: 4 }] },
  },
  'a missing roof': {
    note: '',
    plan: { ...input.plan, masses: [{ ...input.plan.masses[0], roof: undefined }] },
  },
};
const refusals = Object.fromEntries(
  Object.entries(bad).map(([name, v]) => {
    const z1 = proposeBuildingPlanInput.safeParse(v);
    const a1 = validate(JSON.parse(JSON.stringify(v))) as boolean;
    return [
      name,
      {
        zodRefused: !z1.success,
        ajvRefused: !a1,
        firstIssue: z1.success ? null : `${z1.error.issues[0]?.path.join('.')}: ${z1.error.issues[0]?.message}`,
      },
    ];
  }),
);

const strip = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(strip)
    : typeof v === 'object' && v !== null
      ? Object.fromEntries(
          Object.entries(v as Record<string, unknown>)
            .filter(([k]) => k !== 'description')
            .map(([k, x]) => [k, strip(x)]),
        )
      : v;
/** Descriptions kept only where a field's meaning is not plain from its name. */
const KEEP = new Set(['at', 'ridge', 'floorHeight', 'sill', 'steps', 'corners', 'colour', 'pitch', 'note']);
const lean = (v: unknown, key = ''): unknown =>
  Array.isArray(v)
    ? v.map((x) => lean(x, key))
    : typeof v === 'object' && v !== null
      ? Object.fromEntries(
          Object.entries(v as Record<string, unknown>)
            .filter(([k]) => k !== 'description' || KEEP.has(key))
            .map(([k, x]) => [k, k === 'properties' ? Object.fromEntries(Object.entries(x as Record<string, unknown>).map(([pk, pv]) => [pk, lean(pv, pk)])) : lean(x, key)]),
        )
      : v;
const summary = {
  schemaCharacters: schemaText.length,
  schemaCharactersWithoutDescriptions: JSON.stringify(strip(schema)).length,
  schemaCharactersLean: JSON.stringify(lean(schema)).length,
  catalogueToday: {
    tools: 24,
    characters: 23298,
    largest: 'create_texture 4655 (schema 3900)',
    measuredBy: 'toolParams() of packages/ai at 5c59434f, run once from a scratch vitest file outside the repository',
  },
  descriptionCharacters: DESCRIPTION.length,
  toolParamCharacters: JSON.stringify(toolParam).length,
  scriptedInputCharacters: scripted.length,
  zodAccepted: zodResult.success,
  ajvAccepted: ajvOk,
  editorRoundTripUnchanged: unchanged,
  sameBlocksAfterRoundTrip: blocksSame,
  refusals,
  note:
    'The zod refine on a material (colour or block, not both) does not reach the JSON Schema: the API side accepts both and the loop refuses it. An unknown field passes zod (z.object strips it silently) but not the JSON Schema (additionalProperties false): B1120 should use z.strictObject so the loop refuses it too.',
};
writeFileSync(`${out}tool-check.json`, `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify(summary, null, 2));
