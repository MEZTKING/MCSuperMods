/**
 * `msm:geo_model` to a Bedrock geometry file, as stored (ADR 0155 D6, A2): MSM keeps the
 * `minecraft:geometry` document Blockbench and GeckoLib take from Bedrock (format 1.12.0 with box
 * UVs, a format Microsoft's examples use), so it goes as it is, its `format_version` a string, and
 * only each geometry's identifier changed to one unique in the add-on (`names.ts`), which the
 * mob's client entity names. The file goes in the resource pack's entity models folder.
 */
import type {
  BedrockLowerContext,
  BedrockLowering,
  Element,
  Json,
  JsonObject,
} from '@msm/plugin-api';
import { isRecord } from '../lowering/paths';
import { geometryName, splitId } from './names';

/** The key of the geometry list in a stored document. */
const GEOMETRY_LIST = 'minecraft:geometry';

/** The model left out whole, with its reason. */
function leftOut(element: Element, words: string): BedrockLowering {
  return {
    files: [],
    entries: [],
    leftOut: [{ element: { id: element.id, kind: element.kind }, reason: 'missing-name', words }],
  };
}

/** The model's part of the add-on. */
export function lowerGeoModel(element: Element, context: BedrockLowerContext): BedrockLowering {
  if (!isRecord(element.data)) return leftOut(element, 'Its model could not be read.');
  const document = structuredClone(element.data);
  const geometries = document[GEOMETRY_LIST];
  if (!Array.isArray(geometries) || geometries.length === 0) {
    return leftOut(element, 'It holds no geometry to export.');
  }
  const { bedrockId, facts } = context;
  document[GEOMETRY_LIST] = geometries.map((geometry, index): Json => {
    if (!isRecord(geometry)) return geometry;
    const description: JsonObject = isRecord(geometry.description)
      ? { ...geometry.description }
      : {};
    description.identifier = geometryName(bedrockId, index);
    return { ...geometry, description };
  });
  if (typeof document.format_version === 'number') {
    document.format_version = String(document.format_version);
  } else if (typeof document.format_version !== 'string') {
    document.format_version = facts.formatVersions.geometry;
  }
  const { namespace, path } = splitId(bedrockId);
  return {
    files: [
      {
        pack: 'resources',
        path: `${facts.paths.resources.entityModels}/${namespace}/${path}.geo.json`,
        contents: { json: document },
      },
    ],
    entries: [],
    leftOut: [],
  };
}
