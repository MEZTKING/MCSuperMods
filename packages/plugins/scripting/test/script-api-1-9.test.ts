/**
 * Script API 1.9 (ADR 0142 D12, B1008): `Entity.variant` and `Entity.setVariant`, the mob's
 * `msm:variants` (ADR 0142 D7); `World.playBlockAnimation`, a block's `msm:display` model
 * (ADR 0142 D4); `Container.role`, what a slot is for. Held items of any mob stay
 * `Entity.equipment` and `setEquipment` (Script API 1.1), so no second name is added (ADR 0142
 * D12: "keep one name"). The description changes only by additions to the 1.8 one
 * (`test/fixtures/previous/script-api-v1-1.12.0.json`): exactly the members below, documented
 * with the Since line; scripts that use them type-check. 1.5.23 was published before this batch,
 * so the Since line names 1.5.24.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  generateTypings,
  MSM_RUNTIME_TYPINGS,
  parseScriptApi,
  SCRIPT_API,
  type ScriptApi,
} from '../src/index';
import { typeCheck } from './support';

const PREVIOUS: ScriptApi = parseScriptApi(
  JSON.parse(
    readFileSync(new URL('./fixtures/previous/script-api-v1-1.12.0.json', import.meta.url), 'utf8'),
  ),
);

const SINCE = 'Since runtime 1.5.24.';

const ADDED_MEMBERS = [
  'World.playBlockAnimation',
  'Entity.variant',
  'Entity.setVariant',
  'Container.role',
];

describe('script API 1.9 is additive', () => {
  it('keeps every type, member, global, event, function and alias of 1.8', () => {
    expect(SCRIPT_API.version).toBe(1);
    for (const [name, type] of Object.entries(PREVIOUS.types)) {
      const now = SCRIPT_API.types[name];
      expect(now?.extends, name).toBe(type.extends);
      expect(now?.doc, name).toBe(type.doc);
      for (const [key, old] of Object.entries(type.members)) {
        expect(now?.members[key], `${name}.${key}`).toEqual(old);
      }
    }
    expect(SCRIPT_API.events).toEqual(PREVIOUS.events);
    expect(SCRIPT_API.functions).toEqual(PREVIOUS.functions);
    expect(SCRIPT_API.aliases).toEqual(PREVIOUS.aliases);
    expect(SCRIPT_API.globals).toEqual(PREVIOUS.globals);
  });

  it('keeps every previous line of the typings', () => {
    const lines = new Set(MSM_RUNTIME_TYPINGS.split('\n'));
    const previous = generateTypings(PREVIOUS).split('\n');
    expect(previous.filter((line) => !lines.has(line))).toEqual([]);
  });
});

describe('script API 1.9 members', () => {
  it('adds exactly the variant, block animation and slot role members, no type and no event', () => {
    expect(Object.keys(SCRIPT_API.types).filter((name) => !PREVIOUS.types[name])).toEqual([]);
    const added = Object.entries(SCRIPT_API.types).flatMap(([name, type]) =>
      Object.keys(type.members)
        .filter((key) => PREVIOUS.types[name]?.members[key] === undefined)
        .map((key) => `${name}.${key}`),
    );
    expect(added).toEqual(ADDED_MEMBERS);
    const entity = SCRIPT_API.types.Entity?.members;
    expect(entity?.variant).toMatchObject({ kind: 'property', type: 'string', optional: true });
    expect(entity?.setVariant).toMatchObject({ kind: 'method', returns: 'boolean' });
    expect(entity?.setVariant?.kind === 'method' && entity.setVariant.params).toEqual([
      expect.objectContaining({ name: 'id', type: 'string', optional: true }),
    ]);
    const world = SCRIPT_API.types.World?.members.playBlockAnimation;
    expect(world).toMatchObject({ kind: 'method', returns: 'boolean' });
    expect(world?.kind === 'method' && world.params?.map((param) => param.name)).toEqual([
      'pos',
      'name',
    ]);
    expect(SCRIPT_API.types.Container?.members.role).toMatchObject({
      kind: 'method',
      returns: '"storage" | "input" | "fuel" | "output" | undefined',
    });
  });

  it('keeps one name for held items: no heldItem or setHeldItem on Entity', () => {
    const entity = SCRIPT_API.types.Entity?.members ?? {};
    expect(entity.heldItem).toBeUndefined();
    expect(entity.setHeldItem).toBeUndefined();
    expect(entity.equipment).toBeDefined();
    expect(entity.setEquipment).toBeDefined();
  });

  it('documents each new member with the Since line', () => {
    for (const path of ADDED_MEMBERS) {
      const [type, member] = path.split('.') as [string, string];
      const doc = SCRIPT_API.types[type]?.members[member]?.doc ?? '';
      expect(doc.endsWith(`\n\n${SINCE}`), path).toBe(true);
    }
  });

  it('types the new members in the typings', () => {
    const lines = MSM_RUNTIME_TYPINGS.split('\n');
    expect(lines).toContain('  readonly variant?: string;');
    expect(lines.some((line) => line.startsWith('  setVariant(id?: string): boolean;'))).toBe(true);
    expect(
      lines.some((line) =>
        line.startsWith('  playBlockAnimation(pos: Pos, name: string): boolean;'),
      ),
    ).toBe(true);
    expect(
      lines.some((line) =>
        line.startsWith(
          '  role(slot: number): "storage" | "input" | "fuel" | "output" | undefined;',
        ),
      ),
    ).toBe(true);
  });
});

describe('scripts using script API 1.9 type-check', () => {
  it('changes a variant, plays a block animation and reads slot roles', () => {
    const src = [
      'import { msm } from "msm:runtime";',
      'msm.events.on("entity.interact", (e) => {',
      '  const was: string | undefined = e.entity.variant;',
      '  const took: boolean = e.entity.setVariant(was === "mossy" ? undefined : "mossy");',
      '  if (!took) msm.log.info("no variants");',
      '});',
      'msm.events.on("block.interact", (e) => {',
      '  const sent: boolean = e.world.playBlockAnimation(e.block.pos, "animation.grinder.open");',
      '  const container = e.world.getContainer(e.block.pos);',
      '  if (sent && container !== undefined) {',
      '    for (let i = 0; i < container.size; i++) {',
      '      if (container.role(i) === "output") container.set(i);',
      '    }',
      '  }',
      '});',
    ].join('\n');
    expect(typeCheck(src)).toEqual([]);
  });

  it('rejects misuse', () => {
    const bad = [
      'import { msm } from "msm:runtime";',
      'msm.events.on("entity.interact", (e) => {',
      '  const n: number = e.entity.variant;',
      '  e.world.playBlockAnimation(e.entity.pos);',
      '  const role: "chest" | undefined = e.world.getContainer(e.entity.pos)?.role(0);',
      '});',
    ].join('\n');
    expect(typeCheck(bad).length).toBeGreaterThanOrEqual(3);
  });
});
