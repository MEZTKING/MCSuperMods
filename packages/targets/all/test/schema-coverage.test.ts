import { readFile } from 'node:fs/promises';
import type { TargetFacts, VersionedDataFolderKey } from '@msm/plugin-api';
import {
  createSchemaIndex,
  parseVanillaMcdocSymbols,
  type SchemaIndex,
  type SchemaNode,
} from '@msm/schemas';
import { describe, expect, it } from 'vitest';
import { builtInTargets, type TargetBundle } from '../src/index';

/**
 * Misode-parity proxy (Phase 2 plan D4 (a)): no `unsupported` node is reachable from the
 * data pack kinds MSM edits with forms. Checked on every built-in target (B756: one file for
 * every target, in `@msm/targets`).
 */
const COVERED_REFS: readonly string[] = [
  'resource:recipe',
  'resource:loot_table',
  'resource:advancement',
  'resource:predicate',
  'resource:item_modifier',
  'tag:block',
  'tag:item',
  'tag:entity_type',
  'tag:fluid',
  'tag:game_event',
  'tag:function',
  'tag:damage_type',
  'tag:enchantment',
  // Phase 3 (structures and worldgen).
  'resource:dimension',
  'resource:dimension_type',
  'resource:worldgen/biome',
  'resource:worldgen/block_state_provider',
  'resource:worldgen/carver',
  'resource:worldgen/density_function',
  'resource:worldgen/feature',
  'resource:worldgen/flat_level_generator_preset',
  'resource:worldgen/material_condition',
  'resource:worldgen/material_rule',
  'resource:worldgen/multi_noise_biome_source_parameter_list',
  'resource:worldgen/noise',
  'resource:worldgen/noise_settings',
  'resource:worldgen/placed_feature',
  'resource:worldgen/processor_list',
  'resource:worldgen/structure',
  'resource:worldgen/structure_set',
  'resource:worldgen/template_pool',
  'resource:worldgen/world_preset',
  'tag:worldgen/biome',
  'tag:worldgen/structure',
  'tag:worldgen/world_preset',
  // Armour (ADR 0042): MSM item element data and the equipment asset kind.
  'msm:item',
  'msm:item_definition',
  '::java::assets::equipment::Equipment',
  // Data kinds sweep 2 and the resource pack kinds (ADR 0106 D1, D2).
  'resource:decorated_pot_pattern',
  'resource:block_transformer',
  'resource:test_environment',
  'resource:test_instance',
  'resource:sulfur_cube_archetype',
  'resource:context_int_provider',
  'resource:context_float_provider',
  'resource:post_effect',
  'resource:waypoint_style',
  'resource:shader',
];

/**
 * The covered refs whose folder only some targets read (plugin API 1.54.0, ADR 0158 A4): an
 * older target lacking the folder has no schema to cover there.
 */
const VERSIONED_REFS: Readonly<Record<string, VersionedDataFolderKey>> = {
  'resource:decorated_pot_pattern': 'decorated_pot_pattern',
  'resource:block_transformer': 'block_transformer',
  'resource:sulfur_cube_archetype': 'sulfur_cube_archetype',
  'resource:context_int_provider': 'context_int_provider',
  'resource:context_float_provider': 'context_float_provider',
  'resource:worldgen/block_state_provider': 'worldgen/block_state_provider',
  'resource:worldgen/material_condition': 'worldgen/material_condition',
  'resource:worldgen/material_rule': 'worldgen/material_rule',
};

/** The covered refs `target` reads: all but a versioned folder its game lacks. */
function coveredOn(target: TargetFacts): readonly string[] {
  return COVERED_REFS.filter((ref) => {
    const key = VERSIONED_REFS[ref];
    return key === undefined || target.folders.dataSince?.[key] !== undefined;
  });
}

/** Tier-B kinds: reported (not asserted), since unmodelled nodes may remain there. */
const REPORTED_REFS: readonly string[] = [
  'resource:enchantment',
  'resource:damage_type',
  'resource:chat_type',
  'resource:jukebox_song',
  'resource:banner_pattern',
  'resource:painting_variant',
  'resource:trim_material',
  'resource:trim_pattern',
  'resource:dialog',
];

interface Finding {
  path: string;
  reason: string;
}

/** Every `unsupported` node reachable from `root`, each node visited once. */
function findUnsupported(root: SchemaNode): Finding[] {
  const seen = new Set<SchemaNode>();
  const found: Finding[] = [];
  const stack: { node: SchemaNode; path: string }[] = [{ node: root, path: '' }];
  while (stack.length > 0) {
    const { node, path } = stack.pop() as { node: SchemaNode; path: string };
    if (seen.has(node)) continue;
    seen.add(node);
    switch (node.kind) {
      case 'unsupported':
        found.push({ path: path || '/', reason: `${node.rawKind}: ${node.reason}` });
        break;
      case 'struct':
        for (const field of node.fields) {
          stack.push({ node: field.type, path: `${path}/${field.key}` });
          if (field.keyType) stack.push({ node: field.keyType, path: `${path}/${field.key}<key>` });
        }
        node.spreads.forEach((spread, i) => {
          stack.push({ node: spread, path: `${path}/...${i}` });
        });
        break;
      case 'list':
        stack.push({ node: node.item, path: `${path}/[]` });
        break;
      case 'tuple':
        node.items.forEach((item, i) => {
          stack.push({ node: item, path: `${path}/${i}` });
        });
        break;
      case 'union':
        node.members.forEach((member, i) => {
          stack.push({ node: member, path: `${path}/|${i}` });
        });
        break;
      case 'reference':
        stack.push({ node: node.resolve(), path: `${path}->${node.path}` });
        break;
      case 'dispatcher':
        for (const key of node.keys()) {
          const member = node.dispatch(key);
          if (member) stack.push({ node: member, path: `${path}/[${node.registry}=${key}]` });
        }
        break;
      default:
        break;
    }
  }
  return found;
}

async function loadIndex({ target, vendored }: TargetBundle): Promise<SchemaIndex> {
  const raw = JSON.parse(await readFile(vendored.vanillaMcdocSymbols, 'utf8')) as unknown;
  // An older target's renamed folders (ADR 0158 A4): `resource:worldgen/feature` finds
  // `worldgen/configured_feature`'s schema there.
  const dataRenamed = target.folders.dataRenamed;
  return createSchemaIndex(parseVanillaMcdocSymbols(raw), {
    mcVersion: target.mcVersion,
    ...(dataRenamed !== undefined && { dataRenamed }),
  });
}

describe.each(builtInTargets)('$target.id schema coverage', (bundle) => {
  it.each(coveredOn(bundle.target))('reaches no unsupported node from %s', async (ref) => {
    const index = await loadIndex(bundle);
    const findings = findUnsupported(index.resolveSchemaRef(ref));
    expect(findings.map((f) => `${f.path} (${f.reason})`)).toEqual([]);
  });

  it('instantiates tag schemas per registry with id entries', async () => {
    const index = await loadIndex(bundle);
    const tag = index.resolveSchemaRef('tag:item');
    expect(tag.kind).toBe('struct');
    expect(index.resolveSchemaRef('tag:item')).toBe(tag);
    expect(index.resolveSchemaRef('tag:block')).not.toBe(tag);
  });

  it('reports the unsupported nodes left in other kinds', async () => {
    const index = await loadIndex(bundle);
    for (const ref of REPORTED_REFS) {
      const findings = findUnsupported(index.resolveSchemaRef(ref));
      console.log(`${ref}: ${findings.length} unsupported`);
      for (const finding of findings) console.log(`  ${finding.path} (${finding.reason})`);
    }
  });
});
