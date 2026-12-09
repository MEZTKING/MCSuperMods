/**
 * B1114 spike (throwaway), CQ18: a by-hand session of five buildings. Each starts from the plain
 * house the editor opens without a key and is changed one field at a time, the way the spike
 * would change it in the editor while looking at its own description. The tally says which
 * fields were changed most. It is the spike's own session, not a user study.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generate } from './generate.ts';
import { PLAIN_HOUSE } from './plans.ts';
import { renderPng } from './render.ts';
import { buildingPlan } from './schema.ts';

const out = fileURLToPath(new URL('../results/', import.meta.url));
mkdirSync(`${out}pictures`, { recursive: true });

type Edit = [path: string, value: unknown];
interface Session {
  id: string;
  description: string;
  edits: Edit[];
}

const SESSIONS: Session[] = [
  {
    id: 's1-seaside-bungalow',
    description: 'A one-storey seaside bungalow, white walls, a low grey hipped roof, a porch up one step.',
    edits: [
      ['masses.0.floors', 1],
      ['masses.0.footprint.width', 12],
      ['masses.0.footprint.depth', 8],
      ['masses.0.walls.colour', '#dfe8ec'],
      ['masses.0.roof.shape', 'hip'],
      ['masses.0.roof.pitch', 25],
      ['masses.0.roof.material.colour', '#6e6e6e'],
      ['masses.0.windows.0.count', 3],
      ['masses.0.extras', { porch: { side: 'front', width: 4, depth: 2, steps: 1 } }],
    ],
  },
  {
    id: 's2-tudor-house',
    description: 'A two-storey timber-framed house, cream panels with dark beams at the floor line and corners, a steep brown roof, a chimney.',
    edits: [
      ['masses.0.walls.colour', '#e6dcc2'],
      ['masses.0.band', { colour: '#432b14' }],
      ['masses.0.cornerPosts', { colour: '#432b14' }],
      ['masses.0.roof.pitch', 55],
      ['masses.0.roof.material.colour', '#5a3a2a'],
      ['masses.0.windows.0.count', 3],
      ['masses.0.extras', { chimneys: [{ x: 8, z: 3, above: 2 }] }],
    ],
  },
  {
    id: 's3-village-shop',
    description: 'A brick village shop on two floors, its gable to the street, a wide shop window and a double door.',
    edits: [
      ['masses.0.footprint.width', 8],
      ['masses.0.footprint.depth', 10],
      ['masses.0.roof.ridge', 'front_to_back'],
      ['masses.0.walls.colour', '#966153'],
      ['masses.0.roof.material.colour', '#3a3d42'],
      ['masses.0.doors.0.width', 2],
      ['masses.0.doors.0.place', 'left'],
      ['masses.0.windows.1', { sides: ['front'], floors: 'ground', count: 1, width: 3 }],
      ['masses.0.windows.0.floors', 'upper'],
    ],
  },
  {
    id: 's4-narrow-townhouse',
    description: 'A narrow grey stone townhouse of four floors, two windows a floor front and back, a slate roof.',
    edits: [
      ['masses.0.footprint.width', 5],
      ['masses.0.footprint.depth', 9],
      ['masses.0.floors', 4],
      ['masses.0.walls.colour', '#7e7e7e'],
      ['masses.0.windows.0.sides', ['front', 'back']],
      ['masses.0.roof.material.colour', '#3a3d42'],
    ],
  },
  {
    id: 's5-garden-shed',
    description: 'A small green garden shed with a sloping roof and one window.',
    edits: [
      ['masses.0.footprint.width', 4],
      ['masses.0.footprint.depth', 3],
      ['masses.0.floors', 1],
      ['masses.0.floorHeight', 3],
      ['masses.0.roof.shape', 'shed'],
      ['masses.0.walls.colour', '#4f6b4a'],
      ['masses.0.windows.0.count', 1],
      ['masses.0.windows.0.sides', ['left']],
    ],
  },
];

function setPath(root: unknown, path: string, value: unknown): void {
  const parts = path.split('.');
  let node = root as Record<string, unknown>;
  for (const p of parts.slice(0, -1)) node = node[p] as Record<string, unknown>;
  node[parts[parts.length - 1] as string] = value;
}

/** A field's name without the mass and list positions: masses.0.windows.1.count is windows.count. */
const field = (path: string) => path.replace(/^masses\.\d+\./, '').replace(/\.\d+(?=\.|$)/g, '');

const tally = new Map<string, number>();
const rows = [];
for (const s of SESSIONS) {
  const plan = structuredClone(PLAIN_HOUSE);
  const fields = new Set<string>();
  for (const [path, value] of s.edits) {
    setPath(plan, path, value);
    fields.add(field(path));
  }
  for (const f of fields) tally.set(f, (tally.get(f) ?? 0) + 1);
  const parsed = buildingPlan.safeParse(plan);
  if (!parsed.success) throw new Error(`${s.id}: ${JSON.stringify(parsed.error.issues)}`);
  const g = generate(parsed.data);
  for (const view of ['front_right', 'back_left'] as const)
    writeFileSync(`${out}pictures/${s.id}-${view}.png`, renderPng(g.blocks, view));
  rows.push({ id: s.id, description: s.description, edits: s.edits.length, fields: [...fields], blocks: g.stats.blocks, plan });
}
const ranked = [...tally].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
const result = { buildings: rows, fieldsChangedIn: Object.fromEntries(ranked) };
writeFileSync(`${out}session.json`, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify(ranked));
