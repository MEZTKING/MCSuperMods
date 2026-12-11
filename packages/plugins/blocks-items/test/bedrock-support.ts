/**
 * Test helpers for the Bedrock lowerings of blocks: the real add-on facts of a built-in target
 * and a lowering context over a made-up project.
 */
import type {
  BedrockAddonFacts,
  BedrockLowerContext,
  BedrockLowering,
  Element,
  Json,
  JsonObject,
} from '@msm/plugin-api';
import { defaultTargetId, targetById, targetFacts } from '@msm/targets';

/** The add-on facts of a built-in target. */
export async function addonFacts(targetId = defaultTargetId): Promise<BedrockAddonFacts> {
  const facts = await targetById(targetId)?.target.loadBedrockAddonFacts?.();
  if (facts === undefined) throw new Error(`${targetId} has no add-on facts`);
  return facts;
}

/** An element of the made-up project. */
export function element(kind: string, id: string, data: Json): Element {
  return {
    formatVersion: 1,
    id: id as Element['id'],
    kind,
    data,
    meta: { createdAt: '2026-12-11T00:00:00.000Z' },
  };
}

/** A block model element: a parent and textures, or boxes of its own. */
export function model(id: string, data: JsonObject): Element {
  return element('minecraft:model', id, data);
}

/** The short picture name the made-up host gives a project picture: `<ns>_<path with _>`. */
export function shortName(java: string): string {
  return java.replace(':', '_').replaceAll('/', '_');
}

/**
 * A lowering context over `project` (the elements a block may name), as the host gives it: the
 * Bedrock identifier is the element's id, and every project picture has a short name.
 */
export function contextFor(
  facts: BedrockAddonFacts,
  project: readonly Element[],
  bedrockId: string,
  targetId = defaultTargetId,
): BedrockLowerContext {
  const target = targetFacts(targetId);
  if (target === undefined) throw new Error(`no target ${targetId}`);
  return {
    facts,
    target,
    bedrockId,
    pictureOf: (java) => (java.startsWith('minecraft:') ? undefined : shortName(java)),
    projectElement: (kind, id) => project.find((one) => one.kind === kind && one.id === id),
  };
}

/** The block file's `minecraft:block` of a lowering. */
export function blockOf(lowering: BedrockLowering): JsonObject {
  const file = lowering.files.find((one) => one.path.startsWith('blocks/'));
  const contents = file?.contents;
  if (contents === undefined || !('json' in contents)) throw new Error('no block file');
  return (contents.json as JsonObject)['minecraft:block'] as JsonObject;
}

/** The geometry file of a lowering, when it has one. */
export function geometryOf(lowering: BedrockLowering): JsonObject | undefined {
  const file = lowering.files.find((one) => one.path.startsWith('models/blocks/'));
  const contents = file?.contents;
  return contents !== undefined && 'json' in contents ? (contents.json as JsonObject) : undefined;
}
